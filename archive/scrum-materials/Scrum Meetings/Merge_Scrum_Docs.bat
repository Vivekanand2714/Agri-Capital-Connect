@echo off
title Merge Scrum Meeting Documents
echo.
echo Starting Merge Script...
echo.
python "%~dp0merge_scrum_docs.py"
if errorlevel 1 (
    echo.
    echo ERROR: Something went wrong. Make sure Python is installed.
    pause
)
