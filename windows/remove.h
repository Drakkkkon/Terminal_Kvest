void removal(){
 W*p=(W*)GetCommandLineW();int quoted=0;while(*p){if(*p==34)quoted=!quoted;if(!quoted&&*p==32)break;p++;}while(*p==32)p++;
 if(lstrcmpW(p,L"/uninstall"))return;
 U n=GetEnvironmentVariableW(L"LOCALAPPDATA",folder,300);
 if(!n||n>190)ExitProcess(1);
 catW(folder,L"\\Programs\\Terminal Quest\\TerminalQuest.exe");
 GetModuleFileNameW(0,work,450);if(lstrcmpW(work,folder))ExitProcess(1);
 if(MessageBoxW(0,L"Удалить Terminal Quest? Файлы библиотеки и облачные копии останутся.",L"Terminal Quest",0x24)!=6)ExitProcess(2);
 catW(work,L".removed");if(!MoveFileExW(folder,work,1)){MessageBoxW(0,L"Закройте другие экземпляры программы и повторите.",L"Terminal Quest",16);ExitProcess(1);}
 n=GetEnvironmentVariableW(L"APPDATA",folder,300);
 if(n&&n<180){catW(folder,L"\\Microsoft\\Windows\\Start Menu\\Programs\\Terminal Quest.lnk");DeleteFileW(folder);}
 RegDeleteKeyW((I)(int)0x80000001,L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\kz.drakkkkon.terminalquest");
 MessageBoxW(0,L"Регистрация и ярлык удалены. После закрытия можно удалить файл TerminalQuest.exe.removed из папки программы.",L"Terminal Quest",64);
 ExitProcess(0);
}
