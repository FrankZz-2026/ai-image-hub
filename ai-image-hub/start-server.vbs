Dim objShell, objFso
Set objShell = CreateObject("WScript.Shell")
objShell.CurrentDirectory = "C:\Users\Administrator\Documents\New project\ai-image-hub"
objShell.Run "node server.js", 0, False
Set objShell = Nothing
