@echo off
rem Saves all changes in this folder to GitHub.
rem Usage: save "what changed"   (or just double-click)
setlocal
cd /d "%~dp0"
set "msg=%~1"
if not defined msg set "msg=Update site"
git add -A
git diff --cached --quiet
if errorlevel 1 git commit -m "%msg%"
git push
if errorlevel 1 (echo Something went wrong. Your changes were NOT sent to GitHub.) else (echo Saved to GitHub.)
pause
