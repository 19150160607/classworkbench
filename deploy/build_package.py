#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""构建 PythonAnywhere 发布包。数据库必须由调用方通过 --db 明确指定。"""
import argparse
import os
import shutil
import sqlite3
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


COPY_FILES = ['index.html']
COPY_DIRS = ['assets', 'server']
EXCLUDE_PARTS = {'__pycache__', 'data'}
EXCLUDE_SUFFIXES = {'.pyc', '.pyo', '.db', '.db-wal', '.db-shm'}


def copy_runtime(target):
    for name in COPY_FILES:
        shutil.copy2(ROOT / name, target / name)
    for name in COPY_DIRS:
        source = ROOT / name
        for item in source.rglob('*'):
            rel = item.relative_to(ROOT)
            parts = set(rel.parts)
            if parts & EXCLUDE_PARTS and 'data' in parts:
                continue
            if any(part == '__pycache__' for part in rel.parts):
                continue
            if item.is_dir():
                continue
            if item.suffix.lower() in EXCLUDE_SUFFIXES:
                continue
            dest = target / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, dest)
    shutil.copy2(ROOT / 'deploy' / 'pythonanywhere' / 'wsgi.py', target / 'pythonanywhere_wsgi.py')
    shutil.copy2(ROOT / 'deploy' / 'pythonanywhere' / 'README.md', target / 'DEPLOY_README.md')


def copy_database(source, target):
    source = Path(source).resolve()
    if not source.is_file():
        raise SystemExit('数据库不存在：%s' % source)
    dest_path = target / 'server' / 'data' / 'ctwb.db'
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    src = sqlite3.connect(str(source))
    try:
        src.execute('PRAGMA wal_checkpoint(FULL)')
        dst = sqlite3.connect(str(dest_path))
        try:
            src.backup(dst)
            check = dst.execute('PRAGMA quick_check').fetchone()[0]
            dst.execute('PRAGMA journal_mode=DELETE')
            dst.commit()
        finally:
            dst.close()
    finally:
        src.close()
    if check != 'ok':
        raise SystemExit('数据库完整性检查失败：%s' % check)
    for suffix in ('-wal', '-shm'):
        side = Path(str(dest_path) + suffix)
        if side.exists():
            side.unlink()


def build_zip(source_dir, output):
    output = Path(output).resolve()
    output.parent.mkdir(parents=True, exist_ok=True)
    if output.exists():
        output.unlink()
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for item in sorted(source_dir.rglob('*')):
            if item.is_file():
                zf.write(item, Path('classworkbench') / item.relative_to(source_dir))
    return output


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--db', required=True, help='用于发布的 SQLite 数据库')
    parser.add_argument('--out', default=str(ROOT / 'deploy' / 'classworkbench-pythonanywhere.zip'))
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(prefix='ctwb-package-') as tmp:
        target = Path(tmp)
        copy_runtime(target)
        copy_database(args.db, target)
        result = build_zip(target, args.out)
    print('发布包：%s' % result)
    print('大小：%.1f MB' % (result.stat().st_size / 1024 / 1024))


if __name__ == '__main__':
    main()
