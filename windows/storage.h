static W rootDir[320],cloudDir[320],folder[420],work[500],tmpFile[510];
static Save saved;
static struct {U attr;U other[10];W name[260],shortname[14];} found;
static char netbuf[4097];
Entry *allocate(){return (Entry*)HeapAlloc(GetProcessHeap(),8,(I)sizeof(Entry));}
void catW(W*a,W*b){while(*a)a++;while((*a++=*b++));}
void setW(W*a,W*b){*a=0;catW(a,b);}
void join(W*a,W*b,W*c){setW(a,b);catW(a,L"\\");catW(a,c);}
void unique(W*a){U g[4];if((int)CoCreateGuid(g)){*a=0;return;}for(int i=0;i<32;i++)a[i]=L"0123456789abcdef"[(g[i/8]>>(4*(i%8)))&15];a[32]=0;}
int readSave(W*f){
 I h=CreateFileW(f,0x80000000,1,0,3,128,0);if(h==-1)return 0;
 U n=0;int ok=ReadFile(h,&saved,sizeof saved,&n,0);CloseHandle(h);
 return ok&&n==sizeof saved&&valid(&saved.b)&&saved.scene>=0&&saved.scene<saved.b.n&&saved.kind>=0&&saved.kind<=2&&saved.cat>=0&&saved.cat<=6;
}
int writeSave(W*f,Save*s){
 setW(tmpFile,f);catW(tmpFile,L".");W id[36];unique(id);if(!id[0])return 0;catW(tmpFile,id);
 I h=CreateFileW(tmpFile,0x40000000,0,0,1,128,0);if(h==-1)return 0;
 U n=0;int ok=WriteFile(h,s,sizeof *s,&n,0)&&n==sizeof *s&&FlushFileBuffers(h);CloseHandle(h);
 if(ok&&MoveFileExW(tmpFile,f,9))return 1;
 DeleteFileW(tmpFile);return 0;
}
int persist(Entry*e){
 if(!rootDir[0])return 0;
 if(!e->file[0]){unique(e->file);if(!e->file[0])return 0;catW(e->file,L".tqs");}
 join(work,rootDir,e->file);return writeSave(work,&e->s);
}
void load(){
 built[0].s.b=book0;built[1].s.b=book1;
 setW(built[0].file,L"cave.tqs");setW(built[1].file,L"goblin.tqs");
 U n=GetEnvironmentVariableW(L"OneDrive",cloudDir,300);cloud=n>0&&n<260;
 n=GetEnvironmentVariableW(L"LOCALAPPDATA",rootDir,300);
 if(!n||n>245){rootDir[0]=0;msg("Нет доступа к LocalAppData");return;}
 catW(rootDir,L"\\TerminalQuest");CreateDirectoryW(rootDir,0);
 for(int i=0;i<2;i++){join(work,rootDir,built[i].file);if(readSave(work)&&saved.scene<built[i].s.b.n){saved.b=built[i].s.b;saved.kind=0;built[i].s=saved;}}
 join(work,rootDir,L"*.tqs");I h=FindFirstFileW(work,&found);if(h==-1)return;
 do{if(found.attr&1040)continue;int n=0;while(found.name[n])n++;if(n!=36)continue;
 join(work,rootDir,found.name);if(!readSave(work)||!saved.kind){msg("Есть нечитаемый файл. Он сохранён на диске.");continue;}
 Entry*e=allocate();if(!e)break;setW(e->file,found.name);e->s=saved;linkEntry(e);
 }while(FindNextFileW(h,&found));FindClose(h);
}
void backup(int restore){
 if(restore){
 path[0]=0;dlg.sz=sizeof dlg;dlg.owner=hwnd;dlg.filter=L"Terminal Quest (*.tqs)\0*.tqs\0";dlg.path=path;dlg.size=1024;dlg.suffix=L"tqs";dlg.flags=0x1808;
 if(!GetOpenFileNameW(&dlg))return;
 if(!readSave(path)){msg("Ошибка чтения копии");return;}
 if(!saved.kind){
 int i=1;W*p=path;for(W*q=path;*q;q++)if(*q=='\\')p=q+1;
 if(!lstrcmpW(p,L"cave.tqs"))i=0;else if(lstrcmpW(p,L"goblin.tqs"))return;
 if(saved.scene>=built[i].s.b.n||MessageBoxW(hwnd,L"Заменить прогресс встроенной игры?",L"Terminal Quest",0x34)!=6)return;
 saved.b=built[i].s.b;join(work,rootDir,built[i].file);if(!rootDir[0]||!writeSave(work,&saved)){msg("Ошибка записи");return;}built[i].s=saved;
 }else{Entry*e=allocate();if(!e)return;e->s=saved;if(!persist(e)){msg("Ошибка записи");return;}linkEntry(e);}
 msg("Копия восстановлена");return;}
 if(!cloud)return;
 join(folder,cloudDir,L"TerminalQuest");CreateDirectoryW(folder,0);
 W id[36];unique(id);if(!id[0])return;catW(folder,L"\\");catW(folder,id);
 if(!CreateDirectoryW(folder,0))goto fail;
 for(int i=0;i<2;i++){join(work,folder,built[i].file);if(!writeSave(work,&built[i].s))goto fail;}
 for(int k=1;k<=2;k++)for(Entry*e=head[k];e;e=e->next){join(work,folder,e->file);if(!writeSave(work,&e->s))goto fail;}
 msg("Файлы записаны в папку OneDrive. Проверьте статус синхронизации.");return;
 fail:msg("Не все файлы удалось скопировать");
}
void fetchGame(int i){
 W url[]=L"https://raw.githubusercontent.com/Drakkkkon/Terminal_Kvest/f74cff462b673fc42f7491e2c8edb89e0235b3a1/windows/catalog/0.txt";
 url[sizeof(url)/2-6]+=i;
 I h=InternetOpenW(L"TerminalQuest/0.4",0,0,0,0);if(!h)goto fail;
 U timeout=8000;InternetSetOptionW(h,2,&timeout,4);InternetSetOptionW(h,6,&timeout,4);
 I f=InternetOpenUrlW(h,url,0,0,0x84000000,0);
 U status=0,size=4,n=0,total=0;int ok=0;
 if(f&&HttpQueryInfoW(f,0x20000013,&status,&size,0)&&status==200){
 while(total<4096&&InternetReadFile(f,netbuf+total,4096-total,&n)){if(!n){ok=1;break;}total+=n;}}
 if(f)InternetCloseHandle(f);InternetCloseHandle(h);netbuf[total]=0;
 if(ok&&parseGame(netbuf,i)){msg("Игра добавлена в «Скачанные»");return;}
 fail:msg("Загрузка не удалась. Проверьте интернет и повторите.");
}
