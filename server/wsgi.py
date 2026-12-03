#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""WSGI 入口：供 PythonAnywhere 等 Python 托管平台调用。"""
import json
import mimetypes
import os
import sys
import time

SERVER_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(SERVER_DIR)
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from server.ctwb_server import (  # noqa: E402
    MAX_BODY,
    SECURITY_HEADERS,
    api_dispatch,
    read_uploaded_file,
    static_file_for_path,
    verify_token,
)

from server.ctwb_server import connect  # noqa: E402
from urllib.parse import parse_qs


STATUS_TEXT = {
    200: '200 OK',
    201: '201 Created',
    400: '400 Bad Request',
    401: '401 Unauthorized',
    403: '403 Forbidden',
    404: '404 Not Found',
    405: '405 Method Not Allowed',
    409: '409 Conflict',
    413: '413 Payload Too Large',
    429: '429 Too Many Requests',
    500: '500 Internal Server Error',
}


def _json_response(start_response, code, payload):
    body = json.dumps(payload, ensure_ascii=False).encode('utf-8')
    headers = list(SECURITY_HEADERS) + [
        ('Content-Type', 'application/json; charset=utf-8'),
        ('Content-Length', str(len(body))),
        ('Cache-Control', 'no-store'),
    ]
    start_response(STATUS_TEXT.get(code, '%d Response' % code), headers)
    return [body]


def _read_json(environ):
    try:
        length = int(environ.get('CONTENT_LENGTH') or 0)
    except ValueError:
        raise ValueError('Content-Length 不正确')
    if length > MAX_BODY:
        raise OverflowError('请求体过大')
    if length <= 0:
        return {}
    raw = environ['wsgi.input'].read(length)
    return json.loads(raw.decode('utf-8'))


def _bearer_token(environ):
    value = environ.get('HTTP_AUTHORIZATION') or ''
    return value[7:].strip() if value.lower().startswith('bearer ') else ''


def _client_ip(environ):
    return environ.get('REMOTE_ADDR') or 'unknown'


def _static_response(start_response, path, method):
    full = static_file_for_path(path)
    if not full:
        return _json_response(start_response, 404, {'message': '页面不存在'})
    try:
        with open(full, 'rb') as fh:
            body = fh.read()
    except OSError:
        return _json_response(start_response, 404, {'message': '页面不存在'})
    mime = mimetypes.guess_type(full)[0] or 'application/octet-stream'
    if full.endswith('.js'):
        mime = 'text/javascript; charset=utf-8'
    elif full.endswith('.css'):
        mime = 'text/css; charset=utf-8'
    elif full.endswith('.html'):
        mime = 'text/html; charset=utf-8'
    elif mime.startswith('text/') or mime.startswith('application/json'):
        mime += '; charset=utf-8'
    headers = list(SECURITY_HEADERS) + [
        ('Content-Type', mime),
        ('Content-Length', str(len(body))),
        ('Cache-Control', 'no-store'),
        ('Last-Modified', time.strftime('%a, %d %b %Y %H:%M:%S GMT', time.gmtime(os.path.getmtime(full)))),
    ]
    start_response('200 OK', headers)
    return [b''] if method == 'HEAD' else [body]


def application(environ, start_response):
    path = environ.get('PATH_INFO') or '/'
    method = (environ.get('REQUEST_METHOD') or 'GET').upper()
    query = parse_qs(environ.get('QUERY_STRING') or '')

    if path == '/api/file' and method in ('GET', 'HEAD'):
        token = (query.get('token') or [''])[0] or _bearer_token(environ)
        conn = connect()
        try:
            user = verify_token(conn, token)
        finally:
            conn.close()
        if not user:
            return _json_response(start_response, 401, {'message': '登录已失效，请重新登录'})
        raw, mime = read_uploaded_file((query.get('examId') or [''])[0], (query.get('id') or [''])[0])
        if raw is None:
            return _json_response(start_response, 404, {'message': '文件不存在或已被删除'})
        headers = list(SECURITY_HEADERS) + [
            ('Content-Type', mime),
            ('Content-Length', str(len(raw))),
            ('Content-Disposition', 'inline'),
        ]
        start_response('200 OK', headers)
        return [b''] if method == 'HEAD' else [raw]

    if path.startswith('/api/'):
        if method not in ('GET', 'POST', 'PUT', 'DELETE'):
            return _json_response(start_response, 405, {'message': '请求方法不支持'})
        try:
            body = _read_json(environ) if method in ('POST', 'PUT') else None
        except OverflowError:
            return _json_response(start_response, 413, {'message': '请求体过大'})
        except Exception:
            return _json_response(start_response, 400, {'message': '请求格式不正确'})
        if method == 'DELETE' and isinstance(body, dict):
            for key, values in query.items():
                body.setdefault(key, values[0] if values else '')
        try:
            code, payload = api_dispatch(method, path, body, _bearer_token(environ), _client_ip(environ))
        except Exception as exc:
            code, payload = 500, {'message': '服务器处理失败：' + str(exc)}
        return _json_response(start_response, code, payload)

    if method not in ('GET', 'HEAD'):
        return _json_response(start_response, 405, {'message': '请求方法不支持'})
    return _static_response(start_response, path, method)


if __name__ == '__main__':
    from wsgiref.simple_server import make_server

    port = int(os.environ.get('PORT') or 8765)
    print('WSGI 开发服务器：http://localhost:%d' % port, flush=True)
    make_server('0.0.0.0', port, application).serve_forever()
