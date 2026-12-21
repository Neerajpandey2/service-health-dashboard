@echo off
rem Windows one-click launcher: double-click this file or run "run" in cmd/PowerShell.
rem It runs run.ps1 without needing to change PowerShell's execution policy.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run.ps1" %*
