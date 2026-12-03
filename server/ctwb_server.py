#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""班级管理系统服务端：静态资源 + SQLite 数据库（零第三方依赖）。

本地运行：python3 server/ctwb_server.py --open
生产运行：由 server/wsgi.py 接管，CTWB_ENV=production。
"""
import base64
import hashlib
import hmac
import json
import os
import re
import socket
import sqlite3
import sys
import threading
import time
import urllib.request
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

# ============================================================
# 一、基础配置
# ============================================================
ROOT = sys._MEIPASS if getattr(sys, 'frozen', False) else os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def env_bool(name, default=False):
    raw = os.environ.get(name)
    if raw is None:
        return default
    return str(raw).strip().lower() in ('1', 'true', 'yes', 'on')


def default_data_dir():
    """打包运行时数据写入用户目录，源码运行仍使用 server/data。"""
    if getattr(sys, 'frozen', False):
        if sys.platform.startswith('win'):
            base = os.environ.get('APPDATA') or os.path.expanduser('~')
        elif sys.platform == 'darwin':
            base = os.path.expanduser('~/Library/Application Support')
        else:
            base = os.environ.get('XDG_DATA_HOME') or os.path.expanduser('~/.local/share')
        return os.path.join(base, 'ClassWorkbench', 'data')
    return os.path.join(ROOT, 'server', 'data')


IS_PRODUCTION = str(os.environ.get('CTWB_ENV', '')).strip().lower() in ('prod', 'production')
ALLOW_REGISTER = env_bool('CTWB_ALLOW_REGISTER', not IS_PRODUCTION)
BOOTSTRAP_PASSWORD = os.environ.get('CTWB_BOOTSTRAP_PASSWORD') or ''
DATA_DIR = os.environ.get('CTWB_DATA_DIR') or default_data_dir()
DB_PATH = os.path.join(DATA_DIR, 'ctwb.db')
DEFAULT_PASSWORD = '123456'
TOKEN_TTL = int(os.environ.get('CTWB_TOKEN_TTL') or (7 * 24 * 3600))
MAX_BODY = 64 * 1024 * 1024
FILE_LIMIT = 30 * 1024 * 1024
UPLOAD_MIME = {
    '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
    '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp',
    '.pdf': 'application/pdf'
}
LOGIN_MAX_FAILS = 8
LOGIN_WINDOW = 10 * 60

DEFAULT_ACCOUNTS = [
    {'name': '郭珊', 'subject': '数学', 'role': 'subject'},
    {'name': '黄思雨', 'subject': '语文', 'role': 'subject'},
    {'name': '詹春柳', 'subject': '英语', 'role': 'subject'},
    {'name': '张豪爽', 'subject': '道德与法治', 'role': 'subject'},
    {'name': '郭月琴', 'subject': '地理', 'role': 'subject'},
    {'name': '何江', 'subject': '信息科技', 'role': 'subject'},
    {'name': '缪松韬', 'subject': '体育与健康、班队活动', 'role': 'homeroom'},
    {'name': '解勋成', 'subject': '美术', 'role': 'subject'},
    {'name': '徐学菊', 'subject': '生物', 'role': 'subject'},
    {'name': '何玉梅', 'subject': '心理健康', 'role': 'subject'},
    {'name': '王卿', 'subject': '音乐', 'role': 'subject'},
    {'name': '秦晋', 'subject': '历史', 'role': 'subject'},
    {'name': '王籽衡', 'subject': '系统管理员', 'role': 'admin'}
]


# ============================================================
# 二、数据库与密码
# ============================================================
def now_str():
    return time.strftime('%Y-%m-%d %H:%M:%S')


def hash_pwd(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), bytes.fromhex(salt), 120000).hex()


def new_salt():
    return os.urandom(16).hex()


def set_account_password(conn, name, password, must_change=False):
    salt = new_salt()
    conn.execute('UPDATE accounts SET salt = ?, pwd_hash = ?, must_change = ? WHERE name = ?',
                 (salt, hash_pwd(password, salt), 1 if must_change else 0, name))
    conn.commit()


def password_is_default(acc):
    try:
        return hmac.compare_digest(acc['pwd_hash'], hash_pwd(DEFAULT_PASSWORD, acc['salt']))
    except Exception:
        return False


def connect():
    os.makedirs(DATA_DIR, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA journal_mode=WAL')
    conn.execute('''CREATE TABLE IF NOT EXISTS doc(
        id INTEGER PRIMARY KEY CHECK(id = 1),
        json TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 1,
        updated_at TEXT NOT NULL
    )''')
    conn.execute('''CREATE TABLE IF NOT EXISTS versions(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        version INTEGER NOT NULL,
        json TEXT NOT NULL,
        created_at TEXT NOT NULL
    )''')
    conn.execute('CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL)')
    conn.execute('''CREATE TABLE IF NOT EXISTS accounts(
        name TEXT PRIMARY KEY,
        subject TEXT NOT NULL,
        role TEXT NOT NULL,
        salt TEXT NOT NULL,
        pwd_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        must_change INTEGER NOT NULL DEFAULT 0
    )''')
    columns = {row['name'] for row in conn.execute('PRAGMA table_info(accounts)').fetchall()}
    if 'must_change' not in columns:
        conn.execute('ALTER TABLE accounts ADD COLUMN must_change INTEGER NOT NULL DEFAULT 0')
    count = conn.execute('SELECT COUNT(*) AS n FROM accounts').fetchone()['n']
    if count == 0:
        bootstrap = BOOTSTRAP_PASSWORD or (DEFAULT_PASSWORD if not IS_PRODUCTION else '')
        if not bootstrap:
            conn.close()
            raise RuntimeError('生产环境首次初始化必须设置 CTWB_BOOTSTRAP_PASSWORD，不能使用默认密码 123456')
        for a in DEFAULT_ACCOUNTS:
            salt = new_salt()
            conn.execute('INSERT INTO accounts(name, subject, role, salt, pwd_hash, created_at, must_change) VALUES(?,?,?,?,?,?,?)',
                         (a['name'], a['subject'], a['role'], salt, hash_pwd(bootstrap, salt), now_str(), 1))
    conn.commit()
    return conn


def account_row(conn, name):
    row = conn.execute('SELECT name, subject, role, salt, pwd_hash, created_at, must_change FROM accounts WHERE name = ?',
                       (name,)).fetchone()
    return dict(row) if row else None


def secret(conn):
    row = conn.execute("SELECT v FROM meta WHERE k = 'secret'").fetchone()
    if row:
        return row['v']
    val = base64.urlsafe_b64encode(os.urandom(32)).decode().rstrip('=')
    conn.execute("INSERT INTO meta(k, v) VALUES('secret', ?)", (val,))
    conn.commit()
    return val


# ============================================================
# 三、登录令牌与限流
# ============================================================
def _token_raw(name, exp, pwd_hash):
    return name + '|' + str(exp) + '|' + str(pwd_hash)[:20]


def make_token(conn, acc):
    exp = int(time.time()) + TOKEN_TTL
    raw = _token_raw(acc['name'], exp, acc['pwd_hash'])
    sig = hmac.new(secret(conn).encode(), raw.encode(), hashlib.sha256).hexdigest()
    b64 = base64.urlsafe_b64encode(acc['name'].encode()).decode().rstrip('=')
    return b64 + '.' + str(exp) + '.' + sig


def verify_token(conn, token):
    try:
        b64, exp, sig = token.split('.')
        name = base64.urlsafe_b64decode(b64 + '=' * (-len(b64) % 4)).decode()
        if int(exp) < time.time():
            return None
        acc = account_row(conn, name)
        if not acc:
            return None
        raw = _token_raw(name, exp, acc['pwd_hash'])
        want = hmac.new(secret(conn).encode(), raw.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(want, sig):
            return None
        return {'name': acc['name'], 'subject': acc['subject'], 'role': acc['role']}
    except Exception:
        return None


_fail_lock = threading.Lock()
_login_fails = {}


def _rate_keys(client_ip, name):
    return (client_ip or 'unknown'), (client_ip or 'unknown') + '|' + (name or '')


def _rate_blocked(key):
    item = _login_fails.get(key)
    if not item:
        return False
    at, count = item
    if time.time() - at > LOGIN_WINDOW:
        _login_fails.pop(key, None)
        return False
    return count >= LOGIN_MAX_FAILS


def login_blocked(client_ip, name):
    with _fail_lock:
        return any(_rate_blocked(k) for k in _rate_keys(client_ip, name))


def mark_login_failure(client_ip, name):
    now = time.time()
    with _fail_lock:
        for key in _rate_keys(client_ip, name):
            at, count = _login_fails.get(key, (now, 0))
            if now - at > LOGIN_WINDOW:
                count = 0
            _login_fails[key] = (now, count + 1)


def clear_login_failure(client_ip, name):
    with _fail_lock:
        for key in _rate_keys(client_ip, name):
            _login_fails.pop(key, None)


def valid_new_password(password):
    return isinstance(password, str) and len(password) >= 8 and len(password) <= 128


def login_account(body, client_ip):
    name = str((body or {}).get('name') or '').strip()
    password = str((body or {}).get('password') or '')
    if not name or not password:
        return 400, {'message': '请输入姓名和密码'}
    if login_blocked(client_ip, name):
        return 429, {'message': '尝试次数过多，请 10 分钟后再试'}
    conn = connect()
    try:
        acc = account_row(conn, name)
        ok = bool(acc) and hmac.compare_digest(acc['pwd_hash'], hash_pwd(password, acc['salt']))
        if not ok:
            mark_login_failure(client_ip, name)
            return 401, {'message': '姓名或密码不正确'}
        clear_login_failure(client_ip, name)
        token = make_token(conn, acc)
        user = {
            'name': acc['name'],
            'subject': acc['subject'],
            'role': acc['role'],
            'mustChangePassword': password_is_default(acc) or bool(acc.get('must_change'))
        }
        return 200, {'ok': True, 'token': token, 'user': user}
    finally:
        conn.close()


def change_account_password(user, body):
    old = str((body or {}).get('oldPassword') or '')
    new = str((body or {}).get('newPassword') or '')
    if not valid_new_password(new):
        return 400, {'message': '新密码至少 8 位，最多 128 位'}
    if old == new:
        return 400, {'message': '新密码不能与旧密码相同'}
    conn = connect()
    try:
        acc = account_row(conn, user['name'])
        if not acc or not hmac.compare_digest(acc['pwd_hash'], hash_pwd(old, acc['salt'])):
            return 401, {'message': '旧密码不正确'}
        set_account_password(conn, acc['name'], new, must_change=False)
        acc = account_row(conn, acc['name'])
        token = make_token(conn, acc)
        return 200, {
            'ok': True,
            'message': '密码已更新，其他设备上的旧登录已失效',
            'token': token,
            'user': {'name': acc['name'], 'subject': acc['subject'], 'role': acc['role'],
                     'mustChangePassword': False}
        }
    finally:
        conn.close()


def register_account(body):
    if not ALLOW_REGISTER:
        return 403, {'message': '公开注册已关闭，请联系系统管理员开通账号'}
    name = str((body or {}).get('name') or '').strip()
    subject = str((body or {}).get('subject') or '').strip()
    password = str((body or {}).get('password') or '')
    if len(name) < 2 or len(name) > 20 or any(c.isspace() for c in name):
        return 400, {'message': '姓名需为 2-20 个字符且不含空格'}
    if not subject or len(subject) > 30:
        return 400, {'message': '请填写任教学科（30 字以内）'}
    if not valid_new_password(password):
        return 400, {'message': '密码至少 8 位'}
    conn = connect()
    try:
        if account_row(conn, name):
            return 409, {'message': '该姓名已注册，请直接登录或换一个姓名'}
        salt = new_salt()
        conn.execute('INSERT INTO accounts(name, subject, role, salt, pwd_hash, created_at, must_change) VALUES(?,?,?,?,?,?,?)',
                     (name, subject, 'subject', salt, hash_pwd(password, salt), now_str(), 0))
        conn.commit()
        return 200, {'ok': True, 'user': {'name': name, 'subject': subject, 'role': 'subject'}}
    finally:
        conn.close()


# ============================================================
# 四、数据读写与权限
# ============================================================
SUBJECT_FORBIDDEN_COLLECTIONS = ('students', 'conduct', 'violations', 'talks', 'leaders', 'roles')
SUBJECT_SETTING_KEYS = ('teacherName', 'currentRole', 'subject')


def _canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def validate_document_write(role, old, new):
    """服务端兜底校验，防止绕过前端直接改写高敏数据。"""
    if role in ('admin', 'homeroom'):
        return ''
    if role != 'subject':
        return '当前账号没有数据写入权限'
    old = old or {}
    for key in SUBJECT_FORBIDDEN_COLLECTIONS:
        if _canonical(old.get(key)) != _canonical(new.get(key)):
            return '当前账号无权修改学生档案、操行分、违纪、谈话、值周或角色配置'
    old_settings = old.get('settings') if isinstance(old.get('settings'), dict) else {}
    new_settings = new.get('settings') if isinstance(new.get('settings'), dict) else {}
    for key in set(old_settings) | set(new_settings):
        if key in SUBJECT_SETTING_KEYS:
            continue
        if _canonical(old_settings.get(key)) != _canonical(new_settings.get(key)):
            return '当前账号无权修改班级基础设置'
    new_settings['currentRole'] = 'subject'
    return ''


def get_versions(conn):
    rows = conn.execute('SELECT id, version, created_at FROM versions ORDER BY id DESC LIMIT 30').fetchall()
    return [dict(r) for r in rows]


def put_document(conn, user, data):
    if not isinstance(data, dict) or not isinstance(data.get('students'), list) \
            or not isinstance(data.get('settings'), dict):
        return 400, {'message': '数据结构不完整，缺少 students 或 settings'}
    row = conn.execute('SELECT json, version FROM doc WHERE id = 1').fetchone()
    old = json.loads(row['json']) if row else {}
    denied = validate_document_write(user['role'], old, data)
    if denied:
        return 403, {'message': denied}
    version = (row['version'] + 1) if row else 1
    text = json.dumps(data, ensure_ascii=False)
    ts = now_str()
    try:
        conn.execute('BEGIN IMMEDIATE')
        if row:
            conn.execute('INSERT INTO versions(version, json, created_at) VALUES(?,?,?)',
                         (row['version'], row['json'], ts))
            conn.execute('DELETE FROM versions WHERE id NOT IN (SELECT id FROM versions ORDER BY id DESC LIMIT 30)')
            conn.execute('UPDATE doc SET json = ?, version = ?, updated_at = ? WHERE id = 1',
                         (text, version, ts))
        else:
            conn.execute('INSERT INTO doc(id, json, version, updated_at) VALUES(1,?,?,?)',
                         (text, version, ts))
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    return 200, {'ok': True, 'version': version, 'updatedAt': ts}


# ============================================================
# 五、API 路由（HTTP 与 WSGI 共用）
# ============================================================
def upload_root():
    path = os.path.join(DATA_DIR, 'uploads')
    os.makedirs(path, exist_ok=True)
    return path


def safe_key(value):
    return re.sub(r'[^A-Za-z0-9_-]', '', str(value or ''))[:64]


def uploaded_file_path(exam_id, file_id):
    exam_id = safe_key(exam_id)
    file_id = safe_key(file_id)
    if not exam_id or not file_id:
        return None
    folder = os.path.join(upload_root(), exam_id)
    if not os.path.isdir(folder):
        return None
    for name in os.listdir(folder):
        if name.startswith(file_id + '.'):
            return os.path.join(folder, name)
    return None


def read_uploaded_file(exam_id, file_id):
    target = uploaded_file_path(exam_id, file_id)
    if not target:
        return None, None
    try:
        with open(target, 'rb') as fh:
            raw = fh.read()
    except OSError:
        return None, None
    ext = os.path.splitext(target)[1].lower()
    return raw, UPLOAD_MIME.get(ext, 'application/octet-stream')


def save_upload(body):
    exam_id = safe_key(body.get('examId'))
    name = str(body.get('name') or '').strip()
    data_b64 = str(body.get('data') or '')
    if not exam_id or not name or not data_b64:
        return 400, {'message': '缺少考试、文件名或文件内容'}
    ext = os.path.splitext(name)[1].lower()
    if ext not in UPLOAD_MIME:
        return 400, {'message': '仅支持 png / jpg / jpeg / gif / webp / bmp / pdf 格式'}
    try:
        raw = base64.b64decode(data_b64)
    except Exception:
        return 400, {'message': '文件内容解码失败'}
    if len(raw) > FILE_LIMIT:
        return 400, {'message': '单个文件不能超过 30MB'}
    folder = os.path.join(upload_root(), exam_id)
    try:
        os.makedirs(folder, exist_ok=True)
        file_id = os.urandom(8).hex()
        with open(os.path.join(folder, file_id + ext), 'wb') as fh:
            fh.write(raw)
    except OSError as exc:
        return 500, {'message': '保存文件失败：' + str(exc)}
    return 200, {
        'ok': True,
        'file': {
            'id': file_id,
            'name': name,
            'size': len(raw),
            'type': UPLOAD_MIME.get(ext, 'application/octet-stream'),
            'kind': str(body.get('kind') or 'paper'),
            'at': now_str()
        }
    }


def delete_upload(exam_id, file_id):
    target = uploaded_file_path(exam_id, file_id)
    if target and os.path.isfile(target):
        try:
            os.remove(target)
        except OSError:
            pass
    return 200, {'ok': True}


def auth_user(conn, token):
    if not token:
        return None
    return verify_token(conn, token)


def api_dispatch(method, path, body, token, client_ip):
    if method == 'GET' and path == '/api/health':
        conn = connect()
        try:
            row = conn.execute('SELECT version, updated_at FROM doc WHERE id = 1').fetchone()
            return 200, {
                'ok': True,
                'service': 'classworkbench',
                'storage': 'sqlite',
                'updatedAt': row['updated_at'] if row else '',
                'version': row['version'] if row else 0,
                'production': IS_PRODUCTION,
                'allowRegister': ALLOW_REGISTER,
                'passwordMinLength': 8
            }
        finally:
            conn.close()

    if method == 'POST' and path == '/api/login':
        return login_account(body, client_ip)

    if method == 'POST' and path == '/api/register':
        return register_account(body)

    if method == 'POST' and path == '/api/files':
        conn = connect()
        try:
            user = auth_user(conn, token)
        finally:
            conn.close()
        if not user:
            return 401, {'message': '登录已失效，请重新登录'}
        return save_upload(body or {})

    if method == 'DELETE' and path == '/api/files':
        conn = connect()
        try:
            user = auth_user(conn, token)
        finally:
            conn.close()
        if not user:
            return 401, {'message': '登录已失效，请重新登录'}
        qs = parse_qs(urlparse(path).query)
        return delete_upload((body or {}).get('examId'), (body or {}).get('id'))

    if method == 'POST' and path == '/api/change-password':
        conn = connect()
        try:
            user = auth_user(conn, token)
        finally:
            conn.close()
        if not user:
            return 401, {'message': '登录已失效，请重新登录'}
        return change_account_password(user, body)

    conn = connect()
    try:
        user = auth_user(conn, token)
        if not user:
            return 401, {'message': '登录已失效，请重新登录'}

        if method == 'GET' and path == '/api/me':
            return 200, {'user': user}

        if method == 'GET' and path == '/api/db':
            row = conn.execute('SELECT json, version, updated_at FROM doc WHERE id = 1').fetchone()
            data = json.loads(row['json']) if row else None
            return 200, {
                'data': data,
                'version': row['version'] if row else 0,
                'updatedAt': row['updated_at'] if row else ''
            }

        if method == 'GET' and path == '/api/versions':
            return 200, {'versions': get_versions(conn)}

        if method == 'PUT' and path == '/api/db':
            return put_document(conn, user, (body or {}).get('data'))
    except Exception as exc:
        return 500, {'message': '服务器处理失败：' + str(exc)}
    finally:
        conn.close()

    return 404, {'message': '接口不存在'}


# ============================================================
# 六、静态资源白名单与安全响应头
# ============================================================
STATIC_TYPES = {'.css', '.js', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.ico', '.woff', '.woff2', '.ttf'}


def static_file_for_path(request_path):
    path = unquote(request_path or '/')
    if '\x00' in path or '\\' in path:
        return None
    if path in ('/', '/index.html'):
        full = os.path.join(ROOT, 'index.html')
        return full if os.path.isfile(full) else None
    if not path.startswith('/assets/'):
        return None
    assets_root = os.path.realpath(os.path.join(ROOT, 'assets'))
    full = os.path.realpath(os.path.join(ROOT, path.lstrip('/')))
    try:
        if os.path.commonpath([full, assets_root]) != assets_root:
            return None
    except ValueError:
        return None
    if not os.path.isfile(full):
        return None
    if os.path.splitext(full)[1].lower() not in STATIC_TYPES:
        return None
    return full


SECURITY_HEADERS = [
    ('X-Content-Type-Options', 'nosniff'),
    ('X-Frame-Options', 'DENY'),
    ('Referrer-Policy', 'no-referrer'),
    ('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()'),
    ('Strict-Transport-Security', 'max-age=31536000; includeSubDomains'),
    ("Content-Security-Policy", "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; "
                              "script-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; "
                              "base-uri 'self'; form-action 'self'; frame-ancestors 'none'"),
]


class Handler(SimpleHTTPRequestHandler):
    server_version = 'ClassWorkbench'
    sys_version = ''

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):
        sys.stderr.write('[%s] %s\n' % (now_str(), fmt % args))

    def end_headers(self):
        path = urlparse(self.path).path
        if path.startswith('/api/') or path.endswith(('.html', '.js', '.css')):
            self.send_header('Cache-Control', 'no-store')
        for key, value in SECURITY_HEADERS:
            self.send_header(key, value)
        super().end_headers()

    def send_json(self, obj, code=200):
        body = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        length = int(self.headers.get('Content-Length') or 0)
        if length <= 0:
            return None
        if length > MAX_BODY:
            raise ValueError('请求体过大')
        return json.loads(self.rfile.read(length).decode('utf-8'))

    def bearer_token(self):
        header = self.headers.get('Authorization') or ''
        return header[7:].strip() if header.lower().startswith('bearer ') else ''

    def client_ip(self):
        return self.client_address[0] if self.client_address else 'unknown'

    def do_HEAD(self):
        path = urlparse(self.path).path
        if path.startswith('/api/') or not static_file_for_path(path):
            return self.send_error(404)
        return super().do_HEAD()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if path == '/api/file':
            qs = parse_qs(parsed.query)
            conn = connect()
            try:
                user = verify_token(conn, (qs.get('token') or [''])[0])
            finally:
                conn.close()
            if not user:
                return self.send_json({'message': '登录已失效，请重新登录'}, 401)
            raw, mime = read_uploaded_file((qs.get('examId') or [''])[0], (qs.get('id') or [''])[0])
            if raw is None:
                return self.send_json({'message': '文件不存在或已被删除'}, 404)
            self.send_response(200)
            self.send_header('Content-Type', mime)
            self.send_header('Content-Length', str(len(raw)))
            self.send_header('Content-Disposition', 'inline')
            self.end_headers()
            self.wfile.write(raw)
            return
        if path.startswith('/api/'):
            try:
                status, payload = api_dispatch('GET', path, None, self.bearer_token(), self.client_ip())
            except Exception as exc:
                status, payload = 500, {'message': '服务器处理失败：' + str(exc)}
            return self.send_json(payload, status)
        if not static_file_for_path(path):
            return self.send_error(404)
        return super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path
        if not path.startswith('/api/'):
            return self.send_error(404)
        try:
            body = self.read_json() or {}
        except Exception:
            return self.send_json({'message': '请求格式不正确'}, 400)
        try:
            status, payload = api_dispatch('POST', path, body, self.bearer_token(), self.client_ip())
        except Exception as exc:
            status, payload = 500, {'message': '服务器处理失败：' + str(exc)}
        return self.send_json(payload, status)

    def do_PUT(self):
        path = urlparse(self.path).path
        if not path.startswith('/api/'):
            return self.send_error(404)
        try:
            body = self.read_json() or {}
        except Exception as exc:
            return self.send_json({'message': '数据格式不正确：' + str(exc)}, 400)
        try:
            status, payload = api_dispatch('PUT', path, body, self.bearer_token(), self.client_ip())
        except Exception as exc:
            status, payload = 500, {'message': '服务器处理失败：' + str(exc)}
        return self.send_json(payload, status)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith('/api/'):
            return self.send_error(404)
        try:
            body = self.read_json() or {}
        except Exception:
            body = {}
        for key, values in parse_qs(parsed.query).items():
            body.setdefault(key, values[0] if values else '')
        try:
            status, payload = api_dispatch('DELETE', path, body, self.bearer_token(), self.client_ip())
        except Exception as exc:
            status, payload = 500, {'message': '服务器处理失败：' + str(exc)}
        return self.send_json(payload, status)


# ============================================================
# 七、本机启动
# ============================================================
def lan_ip():
    """取本机在局域网中的地址，取不到时回退 127.0.0.1。"""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('8.8.8.8', 80))
        return s.getsockname()[0]
    except Exception:
        return '127.0.0.1'
    finally:
        s.close()


def arg_value(name, default=None):
    if name in sys.argv:
        i = sys.argv.index(name)
        if i + 1 < len(sys.argv):
            return sys.argv[i + 1]
    return default


def port_in_use(port):
    try:
        with urllib.request.urlopen('http://127.0.0.1:%d/api/health' % port, timeout=1.5) as resp:
            return resp.status == 200
    except Exception:
        return False


def open_browser(url):
    try:
        webbrowser.open(url)
    except Exception:
        pass


def print_banner(port, ip):
    local_url = 'http://localhost:%d' % port
    print('=' * 60, flush=True)
    print('  班级管理系统已启动', flush=True)
    print('  本机访问：%s' % local_url, flush=True)
    if ip and ip != '127.0.0.1':
        print('  内网访问：http://%s:%d' % (ip, port), flush=True)
        print('  （同一局域网内的电脑/手机浏览器输入上面这行地址即可访问）', flush=True)
    print('  数据文件：%s' % DB_PATH, flush=True)
    print('  关闭此窗口或按 Ctrl+C 可停止服务', flush=True)
    print('=' * 60, flush=True)
    return local_url


def main():
    global DATA_DIR, DB_PATH
    port = int(arg_value('--port', 8765))
    data_dir = arg_value('--data-dir')
    if data_dir:
        DATA_DIR = data_dir
        DB_PATH = os.path.join(DATA_DIR, 'ctwb.db')
    auto_open = '--open' in sys.argv
    local_url = 'http://localhost:%d' % port

    if port_in_use(port):
        ip = lan_ip()
        print('检测到班级管理系统已在运行，无需重复启动。', flush=True)
        print('本机访问：%s' % local_url, flush=True)
        if ip and ip != '127.0.0.1':
            print('内网访问：http://%s:%d' % (ip, port), flush=True)
        if auto_open:
            open_browser(local_url)
        return

    connect().close()
    srv = ThreadingHTTPServer(('0.0.0.0', port), Handler)
    local_url = print_banner(port, lan_ip())
    if auto_open:
        open_browser(local_url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        srv.server_close()


if __name__ == '__main__':
    main()
