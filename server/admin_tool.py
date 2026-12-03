#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""账号与数据库维护工具（仅在服务器终端运行，不通过网站暴露）。"""
import argparse
import getpass
import os
import secrets
import sqlite3
import sys
import time

SERVER_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SERVER_DIR)
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from server import ctwb_server as srv  # noqa: E402


ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'


def generate_password(length=12):
    raw = ''.join(secrets.choice(ALPHABET) for _ in range(length))
    return '-'.join(raw[i:i + 4] for i in range(0, len(raw), 4))


def apply_data_dir(args):
    if args.data_dir:
        srv.DATA_DIR = os.path.abspath(os.path.expanduser(args.data_dir))
        srv.DB_PATH = os.path.join(srv.DATA_DIR, 'ctwb.db')


def db_connect():
    return srv.connect()


def cmd_list(args):
    conn = db_connect()
    try:
        rows = conn.execute('SELECT name, subject, role, created_at FROM accounts ORDER BY rowid').fetchall()
    finally:
        conn.close()
    print('账号数量：%d' % len(rows))
    for row in rows:
        print('%-8s  %-20s  %-10s  %s' % (row['name'], row['subject'], row['role'], row['created_at']))


def cmd_integrity(args):
    conn = db_connect()
    try:
        check = conn.execute('PRAGMA quick_check').fetchone()[0]
        accounts = conn.execute('SELECT COUNT(*) FROM accounts').fetchone()[0]
        versions = conn.execute('SELECT COUNT(*) FROM versions').fetchone()[0]
        doc = conn.execute('SELECT version, updated_at FROM doc WHERE id = 1').fetchone()
    finally:
        conn.close()
    print('数据库：%s' % srv.DB_PATH)
    print('完整性：%s' % check)
    print('账号数：%d，版本快照：%d' % (accounts, versions))
    if doc:
        print('业务数据版本：%s，最近更新：%s' % (doc['version'], doc['updated_at']))
    if check != 'ok':
        raise SystemExit(2)


def cmd_backup(args):
    target = os.path.abspath(os.path.expanduser(args.output))
    os.makedirs(os.path.dirname(target), exist_ok=True)
    source = sqlite3.connect(srv.DB_PATH)
    try:
        source.execute('PRAGMA wal_checkpoint(FULL)')
        dest = sqlite3.connect(target)
        try:
            source.backup(dest)
        finally:
            dest.close()
    finally:
        source.close()
    os.chmod(target, 0o600)
    print('备份完成：%s（%d 字节）' % (target, os.path.getsize(target)))


def cmd_reset(args):
    password = args.password or getpass.getpass('新密码（至少 8 位）：')
    if not srv.valid_new_password(password):
        raise SystemExit('密码至少 8 位')
    conn = db_connect()
    try:
        if not srv.account_row(conn, args.name):
            raise SystemExit('账号不存在：' + args.name)
        srv.set_account_password(conn, args.name, password, must_change=True)
    finally:
        conn.close()
    print('已重置 %s 的密码，旧登录令牌已失效。' % args.name)


def cmd_reset_all(args):
    output = os.path.abspath(os.path.expanduser(args.output))
    if os.path.exists(output) and not args.force:
        raise SystemExit('输出文件已存在；如确认覆盖请加 --force')
    conn = db_connect()
    try:
        rows = conn.execute('SELECT name, subject, role FROM accounts ORDER BY rowid').fetchall()
        if not rows:
            raise SystemExit('数据库没有账号')
        records = []
        for row in rows:
            pwd = generate_password(args.length)
            srv.set_account_password(conn, row['name'], pwd, must_change=True)
            records.append((row['name'], row['subject'], row['role'], pwd))
    finally:
        conn.close()
    os.makedirs(os.path.dirname(output), exist_ok=True)
    old_umask = os.umask(0o077)
    try:
        with open(output, 'w', encoding='utf-8') as fh:
            fh.write('班级管理系统账号初始密码\n')
            fh.write('生成时间：%s\n' % time.strftime('%Y-%m-%d %H:%M:%S'))
            fh.write('注意：此文件包含明文密码，请勿上传到网站、网盘或群聊。\n\n')
            fh.write('姓名\t任教学科\t角色\t初始密码\n')
            for name, subject, role, pwd in records:
                fh.write('%s\t%s\t%s\t%s\n' % (name, subject, role, pwd))
    finally:
        os.umask(old_umask)
    os.chmod(output, 0o600)
    print('已重置 %d 个账号的密码。' % len(records))
    print('凭据文件：%s' % output)
    print('请通过线下方式分别发送给每位教师，首次登录后立即修改。')


def cmd_add(args):
    if not srv.valid_new_password(args.password):
        raise SystemExit('密码至少 8 位')
    conn = db_connect()
    try:
        if srv.account_row(conn, args.name):
            raise SystemExit('账号已存在：' + args.name)
        salt = srv.new_salt()
        conn.execute('INSERT INTO accounts(name, subject, role, salt, pwd_hash, created_at, must_change) VALUES(?,?,?,?,?,?,?)',
                     (args.name, args.subject, args.role, salt, srv.hash_pwd(args.password, salt), srv.now_str(), 1))
        conn.commit()
    finally:
        conn.close()
    print('已新增账号：%s' % args.name)


def build_parser():
    parser = argparse.ArgumentParser(description='班级管理系统账号与数据库维护工具')
    parser.add_argument('--data-dir', help='数据库目录，默认 server/data')
    sub = parser.add_subparsers(dest='command', required=True)

    sub.add_parser('list', help='列出账号（不显示密码）').set_defaults(func=cmd_list)
    sub.add_parser('integrity', help='检查 SQLite 完整性').set_defaults(func=cmd_integrity)

    backup = sub.add_parser('backup', help='生成一致性数据库备份')
    backup.add_argument('--output', required=True)
    backup.set_defaults(func=cmd_backup)

    reset = sub.add_parser('reset-password', help='重置单个账号密码')
    reset.add_argument('--name', required=True)
    reset.add_argument('--password', help='不传则交互输入')
    reset.set_defaults(func=cmd_reset)

    reset_all = sub.add_parser('reset-all', help='为全部账号生成不同随机密码')
    reset_all.add_argument('--output', required=True)
    reset_all.add_argument('--length', type=int, default=12)
    reset_all.add_argument('--force', action='store_true')
    reset_all.set_defaults(func=cmd_reset_all)

    add = sub.add_parser('add-account', help='新增教师账号')
    add.add_argument('--name', required=True)
    add.add_argument('--subject', required=True)
    add.add_argument('--role', choices=['subject', 'homeroom', 'admin'], default='subject')
    add.add_argument('--password', required=True)
    add.set_defaults(func=cmd_add)
    return parser


def main():
    parser = build_parser()
    args = parser.parse_args()
    apply_data_dir(args)
    args.func(args)


if __name__ == '__main__':
    main()
