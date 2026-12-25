@echo off
cd /d "%~dp0"

set "PY=python"
where python >nul 2>nul
if errorlevel 1 set "PY=py"

%PY% -X utf8 -c "import json,os;os.makedirs('photos',exist_ok=True);e=('.jpg','.jpeg','.png','.webp','.gif');f=sorted(x for x in os.listdir('photos') if not x.startswith('.') and x.lower().endswith(e));json.dump(f,open('photos/manifest.json','w',encoding='utf-8'),ensure_ascii=False,indent=2);print();print('\u5df2\u626b\u63cf photos \u6587\u4ef6\u5939\uff0c\u5171 '+str(len(f))+' \u5f20\u7167\u7247');[print('   '+n) for n in f];print();print('\u6e05\u5355\u5df2\u5199\u5165 photos/manifest.json');print('\u5b8c\u6210\uff1a\u8fd9\u4efd\u76ee\u5f55\u53ef\u76f4\u63a5\u4e0a\u4f20\u5230\u6258\u7ba1\u5e73\u53f0\uff0c\u7167\u7247\u4f1a\u8ddf\u7ad9\u70b9\u4e00\u8d77\u6c38\u4e45\u751f\u6548');print('\u4e0a\u4f20\u524d\u5efa\u8bae\u53cc\u51fb\u300c\u6253\u5f00\u661f\u94bb\u5723\u8bde\u6811.bat\u300d\u5148\u9884\u89c8\u6548\u679c')"
if errorlevel 1 pause
echo.
pause
