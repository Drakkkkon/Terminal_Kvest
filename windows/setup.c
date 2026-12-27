typedef long long I;typedef unsigned short W;typedef unsigned int U;
#include "api.h"
extern unsigned char payload[],payload_end[];
static W dest[512],app[512],tmp[512],link[512],str[1200],uninstall[512];
static W key[]=L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\kz.drakkkkon.terminalquest";
static I hk=(I)(int)0x80000001;
int silent;
void add(W*a,W*b){while(*a)a++;while((*a++=*b++));}
void set(W*a,W*b){*a=0;add(a,b);}
void fail(){if(!silent)MessageBoxW(0,L"Не удалось завершить установку. Закройте Terminal Quest и проверьте доступ к папке.",L"Terminal Quest",16);ExitProcess(1);}
void reg(W*k,W*v){int n=1;while(v[n-1])n++;if((int)RegSetKeyValueW(hk,key,k,1,(U*)v,n*2))fail();}
typedef I(*Fn)();
static U cls[]={0x00021401,0,0xc0,0x46000000},iid[]={0x000214f9,0,0xc0,0x46000000},pf[]={0x10b,0,0xc0,0x46000000};
int shortcut(){
 Fn **s=0,**p=0;
 if((int)CoInitializeEx(0,2)<0||(int)CoCreateInstance(cls,0,1,iid,&s)||!s)return 0;
 if((int)(*s)[20](s,app)||(int)(*s)[0](s,pf,&p)||!p)return 0;
 return !(int)(*p)[6](p,link,1);
}
void start(){
 W*p=(W*)GetCommandLineW();int quoted=0;
 while(*p){if(*p==34)quoted=!quoted;if(!quoted&&*p==32)break;p++;}while(*p==32)p++;
 silent=!lstrcmpW(p,L"/S");
 U n=GetEnvironmentVariableW(L"LOCALAPPDATA",dest,400);if(!n||n>190)fail();
 add(dest,L"\\Programs");set(app,dest);add(app,L"\\Terminal Quest\\TerminalQuest.exe");
 n=GetEnvironmentVariableW(L"APPDATA",link,400);if(!n||n>180)fail();
 add(link,L"\\Microsoft\\Windows\\Start Menu\\Programs\\Terminal Quest.lnk");
 if(!silent){
 if(MessageBoxW(0,L"Установить Terminal Quest 0.4.0 для текущего пользователя?\n\nИгра появится в меню «Пуск». Сохранения останутся в отдельной папке.",L"Мастер установки  •  1 из 2",0x24)!=6)ExitProcess(2);
 set(str,L"Файл программы будет установлен или обновлён по адресу\n\n");add(str,app);add(str,L"\n\nПродолжить?");
 if(MessageBoxW(0,str,L"Мастер установки  •  2 из 2",0x24)!=6)ExitProcess(2);}
 CreateDirectoryW(dest,0);add(dest,L"\\Terminal Quest");CreateDirectoryW(dest,0);
 set(tmp,dest);add(tmp,L"\\TerminalQuest.new");I h=CreateFileW(tmp,0x40000000,0,0,1,128,0);if(h==-1)fail();
 U written=0,size=payload_end-payload;
 int ok=WriteFile(h,payload,size,&written,0)&&written==size&&FlushFileBuffers(h);CloseHandle(h);
 if(!ok||!MoveFileExW(tmp,app,9)){DeleteFileW(tmp);fail();}
 if(!shortcut())fail();
 reg(L"DisplayName",L"Terminal Quest");reg(L"DisplayVersion",L"0.4.0");reg(L"InstallLocation",dest);reg(L"DisplayIcon",app);
 set(uninstall,L"\"");add(uninstall,app);add(uninstall,L"\" /uninstall");reg(L"UninstallString",uninstall);
 if(!silent&&MessageBoxW(0,L"Готово. Запустить Terminal Quest?",L"Мастер установки",0x24)==6)ShellExecuteW(0,L"open",app,0,dest,1);
 ExitProcess(0);
}
