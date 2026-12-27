#include "quest.c"
#include "api.h"
typedef struct{int x,y,r,b;} Rect;
typedef struct{U sz;I owner,inst; W *filter,*custom;U m,idx;W *path;U size;W *title;U n;W *dir,*caption;U flags;W off,ext;W *suffix;I data,hook,tpl,res;U r,ex;} Dialog;
typedef struct{Book a,b,c;} Pack;
static Pack pack;
static Dialog dlg;
static W path[1024],buf[2048],temp[2048];
static I hwnd,dc,font,ed,ok,cancel;
static int ww=1200,hh=760,sz;
static char*target;
static int cap,vw=1200,vh=760,ox,oy;
#include "storage.h"
void prefs(int save){
 I root=(I)(int)0x80000001; W *pathName=L"Software\\TerminalQuest",*value=L"Palette";
 U v=theme*8+accent,size=4;
 if(save){
  if((int)RegSetKeyValueW(root,pathName,value,4,&v,4))MessageBoxW(hwnd,L"Тема действует до закрытия окна.",L"Terminal Quest",48);
 }else if(!(int)RegGetValueW(root,pathName,value,16,0,&v,&size)&&v<32){
 theme=v/8;accent=v%8;
 }
}
void disk(int save){
 path[0]=0;

 dlg.sz=sizeof dlg;dlg.owner=hwnd;dlg.filter=L"Terminal Quest (*.tqw)\0*.tqw\0";dlg.path=path;dlg.size=1024;dlg.suffix=L"tqw";dlg.flags=0x808|(save?2:0x1000);
 if(!(save?GetSaveFileNameW(&dlg):GetOpenFileNameW(&dlg)))return;
 I h=CreateFileW(path,save?0x40000000:0x80000000,1,0,save?2:3,128,0);U n=0;
 if(h==-1)goto fail;
 if(save){pack.a=book0;pack.b=book1;pack.c=*B;WriteFile(h,&pack,sizeof pack,&n,0);}
 else ReadFile(h,&pack,sizeof pack,&n,0);
 CloseHandle(h);if(n!=sizeof pack)goto fail;
 if(!save){
 Book *list[]={&pack.a,&pack.b,&pack.c};
 for(int j=0;j<3;j++){Book*p=list[j];if(p->n<1||p->n>9||p->name[95])goto fail;
 for(int i=0;i<p->n;i++){Scene*s=p->s+i;if(s->name[95]||s->body[639]||s->n<0||s->n>3||s->end<0||s->end>2)goto fail;
 for(int k=0;k<s->n;k++)if(s->c[k].label[191]||s->c[k].to<0||s->c[k].to>=p->n)goto fail;}}
 importBook(&pack.c);return;}
 return;
 fail:MessageBoxW(hwnd,L"Ошибка файла проекта",L"Terminal Quest",16);
}
U rgb(U c){return (c>>16)|(c&65280)|((c&255)<<16);}
void box(int x,int y,int w,int h,U c){Rect r={x,y,x+w,y+h};I b=CreateSolidBrush(rgb(c));FillRect(dc,&r,b);DeleteObject(b);}
void txt(int x,int y,int n,int w,U c,const char*s){
 I f=CreateFontW(-n,0,0,0,n>=19?700:400,0,0,0,1,0,0,5,0,L"Consolas"),o=SelectObject(dc,f);
 SetTextColor(dc,rgb(c));MultiByteToWideChar(65001,0,s,-1,buf,2048);
 Rect r={x,y,x+w,y+(n==18?72:n+6)};DrawTextW(dc,buf,-1,&r,2048|(n==18?16:32800));SelectObject(dc,o);DeleteObject(f);}
void edit(char*p,int n,int multi){
 target=p;cap=n;MultiByteToWideChar(65001,0,p,-1,buf,2048);
 int w=ww*2/3,x=ww/6,y=hh/3,h=multi?128:38;
 ed=CreateWindowExW(512,L"EDIT",buf,0x50010000|(multi?0x200044:128),x,y,w,h,hwnd,101,0,0);
 ok=CreateWindowExW(0,L"BUTTON",L"Применить",0x50010000,x,y+h,130,36,hwnd,102,0,0);
 cancel=CreateWindowExW(0,L"BUTTON",L"Отмена",0x50010000,x+130,y+h,114,36,hwnd,103,0,0);
 SendMessageW(ed,48,font,1);SendMessageW(ed,197,n-1,0);SetFocus(ed);SendMessageW(ed,177,0,-1);
}
void finish(int save){
 if(save){GetWindowTextW(ed,temp,2048);int k=WideCharToMultiByte(65001,0,temp,-1,0,0,0,0);
 if(k>cap||k<=1){MessageBoxW(hwnd,L"Пустой или слишком длинный текст",L"Terminal Quest",48);return;}
 WideCharToMultiByte(65001,0,temp,-1,target,cap,0,0);if(target!=title){dirty=1;checkpoint();}}
 DestroyWindow(ed);DestroyWindow(ok);DestroyWindow(cancel);ed=0;SetFocus(hwnd);InvalidateRect(hwnd,0,0);
}
I proc(I h,U msg,I w,I l){
 if(msg==2){PostQuitMessage(0);return 0;}
 if(msg==16&&(ed||dirty)&&MessageBoxW(h,L"Закрыть без сохранения?",L"Terminal Quest",0x34)!=6)return 0;
 if(msg==273&&ed&&!(w>>16)&&((w&65535)==102||(w&65535)==103)){finish((w&65535)==102);return 0;}
 if(msg==36){int*p=(int*)l;p[6]=760;p[7]=520;return 0;}
 if(msg==5){ww=l&65535;hh=l>>16;vw=ww;vh=ww*760/1200;if(vh>hh){vh=hh;vw=hh*1200/760;}ox=(ww-vw)/2;oy=(hh-vh)/2;InvalidateRect(h,0,0);return 0;}
 if(!ed&&msg==258&&!panel&&!home&&mode==2){
 int n=len(command);
 if(w==13)submit();
 else if(w==8&&n){while(n>0&&(command[--n]&192)==128);command[n]=0;}
 else if(w>=32&&w<65536&&n<185){W c[2]={w,0};WideCharToMultiByte(65001,0,c,-1,command+n,196-n,0,0);}
 InvalidateRect(h,0,0);return 0;}
 if(msg==20)return 1;
 if(msg==15){
 compact=!home&&mode==2&&ww*10<hh*14;
 int logical=compact?920:1200;vw=ww;vh=ww*760/logical;if(vh>hh){vh=hh;vw=hh*logical/760;}ox=(ww-vw)/2;oy=(hh-vh)/2;
 I ps[16];I out=BeginPaint(h,ps);dc=CreateCompatibleDC(out);I bitmap=CreateCompatibleBitmap(out,1200,760),old=SelectObject(dc,bitmap);SetBkMode(dc,1);draw();SetStretchBltMode(out,4);Rect area={0,0,ww,hh};I brush=CreateSolidBrush(0);FillRect(out,&area,brush);DeleteObject(brush);StretchBlt(out,ox,oy,vw,vh,dc,1200-logical,0,logical,760,0xcc0020);SelectObject(dc,old);DeleteObject(bitmap);DeleteDC(dc);EndPaint(h,ps);return 0;}
 if(!ed&&vw&&vh&&(msg==512||msg==513)){int id=find((compact?280:0)+((int)(l&65535)-ox)*(compact?920:1200)/vw,((int)((l>>16)&65535)-oy)*760/vh);if(msg==513){action(id);nh=0;InvalidateRect(h,0,0);}else if(hover!=id){hover=id;InvalidateRect(h,0,0);}return 0;}
 if(!ed&&msg==256){if(w==113){action(90);InvalidateRect(h,0,0);return 0;}if(panel){if(w==27)action(90);InvalidateRect(h,0,0);return 0;}if(w==27){if(command[0])command[0]=0;else leave();nh=0;}if(!home&&w==116){action(3);nh=0;}InvalidateRect(h,0,0);return 0;}
 return DefWindowProcW(h,msg,w,l);}
#include "remove.h"
void start(){
 SetProcessDPIAware();removal();prefs(0);load();I inst=GetModuleHandleW(0);I wc[]={3,(I)proc,0,inst,LoadIconW(0,32512),LoadCursorW(0,32512),0,0,(I)L"QuestWin"};
 RegisterClassW(wc);font=CreateFontW(-19,0,0,0,400,0,0,0,1,0,0,5,0,L"Consolas");
 int w=1216,h=799;if(GetSystemMetrics(1)<850){w=1040;h=680;}int sw=GetSystemMetrics(0),sh=GetSystemMetrics(1);if(w>sw-32)w=sw-32;if(h>sh-90)h=sh-90;
 hwnd=CreateWindowExW(0,L"QuestWin",L"Terminal Quest 0.4.0  •  Терминал Квест",0x02cf0000,0x80000000,0,w,h,0,0,inst,0);
 if(!hwnd)ExitProcess(1);int dark=1;DwmSetWindowAttribute(hwnd,20,&dark,4);ShowWindow(hwnd,5);
 I m[8];while((int)GetMessageW(m,0,0,0)>0){if(ed&&m[1]==256&&(m[2]==27||(m[2]==13&&cap!=640))){finish(m[2]==13);continue;}TranslateMessage(m);DispatchMessageW(m);}ExitProcess(0);
}
