@echo off
title Editor Server
echo Starting languagetour Editor...
cd /d "%~dp0dist"
start http://localhost:8088
python -m http.server 8088
