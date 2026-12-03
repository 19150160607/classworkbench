# 固定公网域名与数据库部署说明

推荐平台：PythonAnywhere 免费方案。固定域名格式为：

```text
https://你的用户名.pythonanywhere.com
```

用户名一旦注册成功，该子域名就是固定地址，不需要购买域名，也不需要自己配置 DNS。按平台当前注册流程，通常只需邮箱、用户名和密码，不要求上传身份证；平台政策可能调整，注册时请以页面上的最新条款为准。

## 一、发布前必须确认

本项目包含真实学生、家长和教师信息，属于敏感个人信息。上传公网前必须：

1. 取得学校、年级或班主任的数据发布授权，并明确访问人员范围。
2. 不把学生成绩、家庭联系方式等资料开放给无关人员。
3. 使用发布包中的独立数据库，不要直接上传仍使用初始密码的旧数据库。
4. 妥善保管账号密码清单，不把清单上传到网站、网盘、群聊或代码仓库。
5. 定期下载数据库备份；免费平台仍需遵守个人信息保护和数据出境相关规定。

## 二、准备固定域名

1. 打开 `https://www.pythonanywhere.com/registration/register/beginner/` 注册免费账号。
2. 选择一个未被占用的英文用户名，例如 `zhxinghe`。注册成功后，固定地址即为 `https://zhxinghe.pythonanywhere.com`。
3. 免费账号无需绑定信用卡。若用户名已被占用，只能选择其他用户名。

## 三、上传发布包

本项目已生成：

```text
deploy/classworkbench-pythonanywhere.zip
```

1. 登录 PythonAnywhere，进入 **Files**。
2. 把压缩包上传到 `/home/你的用户名/`。
3. 打开 **Consoles → Bash**，执行：

```bash
cd ~
unzip -o classworkbench-pythonanywhere.zip -d classworkbench
chmod 700 ~/classworkbench/server/data
chmod 600 ~/classworkbench/server/data/ctwb.db
```

## 四、创建 Web 应用

1. 进入 **Web**，点击 **Add a new web app**。
2. 选择 **Manual configuration**，再选择 **Python 3.10** 或平台提供的较新 Python 3。
3. 项目目录填写：`/home/你的用户名/classworkbench`。
4. 打开页面中的 **WSGI configuration file** 链接，把文件全部内容替换为发布包根目录 `pythonanywhere_wsgi.py` 的内容。
5. 确认模板中的项目路径是 `~/classworkbench`；若上传目录不同，修改 `PROJECT_DIR`。
6. 点击绿色的 **Reload** 按钮。
7. 访问固定域名，应看到教师登录页。

## 五、首次登录与密码

发布包内数据库已经为全部教师生成各自不同的随机密码。明文清单保存在本机的：

```text
deploy/credentials/账号初始密码-请勿上传.txt
```

管理员账号为 `王籽衡`。首次登录后右上角会立即弹出改密窗口。请通过线下方式把每位教师自己的初始密码单独发给本人，并要求首次登录后修改。

如需在服务器上重新生成密码：

```bash
cd ~/classworkbench
python3 server/admin_tool.py --data-dir server/data reset-all \
  --output ~/account-passwords.txt
chmod 600 ~/account-passwords.txt
```

查看账号（不会显示密码）：

```bash
cd ~/classworkbench
python3 server/admin_tool.py --data-dir server/data list
```

## 六、数据库检查与备份

数据库文件位于：

```text
/home/你的用户名/classworkbench/server/data/ctwb.db
```

检查完整性：

```bash
cd ~/classworkbench
python3 server/admin_tool.py --data-dir server/data integrity
```

生成一致性备份：

```bash
cd ~/classworkbench
python3 server/admin_tool.py --data-dir server/data backup \
  --output ~/backups/ctwb-$(date +%Y%m%d-%H%M).db
```

建议每周下载一次备份到本地加密存储。免费账号不要依赖平台自身作为唯一备份。

## 七、上线验收

打开 `https://你的用户名.pythonanywhere.com/api/health`，应看到：

```json
{
  "ok": true,
  "storage": "sqlite",
  "production": true,
  "allowRegister": false
}
```

继续检查：

- 未登录不能读取 `/api/db`。
- 直接访问 `/server/data/ctwb.db` 返回 404。
- 管理员可登录，错误密码有明确提示。
- 修改密码后，旧密码和旧设备登录失效。
- 手机 4G/5G 网络可正常打开。
- 重新部署或重启 Web App 后，数据仍在。

## 八、免费方案限制

- 免费 Web App 有 CPU 秒数限制，但班级管理系统访问量通常较低。
- 免费账号可能要求定期续期 Web App，平台会提前发邮件提醒。
- 固定的是 `*.pythonanywhere.com` 子域名，不是自定义顶级域名。
- 平台服务器在境外；真实学生数据是否允许出境、是否适合第三方托管，必须先按学校规定确认。
- 正式录入真实数据前，请分别用手机 4G/5G 和校园网测试访问；若网络不可达，应改用学校认可且完成合规手续的境内服务器。
- 平台政策、免费额度和注册要求可能变化，以上线当天页面为准。
