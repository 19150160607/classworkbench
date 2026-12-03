# -*- coding: utf-8 -*-
"""粘贴到 PythonAnywhere 的 WSGI 配置文件中使用。

默认项目目录：~/classworkbench
固定访问地址：https://<你的PythonAnywhere用户名>.pythonanywhere.com
"""
import os
import sys

PROJECT_DIR = os.environ.get('CTWB_PROJECT_DIR') or os.path.expanduser('~/classworkbench')
if PROJECT_DIR not in sys.path:
    sys.path.insert(0, PROJECT_DIR)

os.environ.setdefault('CTWB_ENV', 'production')
os.environ.setdefault('CTWB_ALLOW_REGISTER', '0')
os.environ.setdefault('CTWB_DATA_DIR', os.path.join(PROJECT_DIR, 'server', 'data'))

from server.wsgi import application  # noqa: E402,F401
