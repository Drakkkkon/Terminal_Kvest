typedef unsigned int U;
typedef long long I;
typedef unsigned short W;
typedef struct{char label[192]; int to;} Choice;
typedef struct{char name[96],body[640]; int end,n; Choice c[3];} Scene;
typedef struct{char name[96];int n;Scene s[9];} Book;
#include "stories.h"
Book draft={"Новый квест",1,{{"Начало","Здесь начинается история."}}};
Book *books[]={&book0,&book1,&draft};
int compact;
int home=1,page,own,downloads,preview,backScene;
char title[96]="Моя история";
int bi,mode,at,key,sword,dead,won,hover=-1,dirty;
typedef struct{int x,y,w,h,id;} Hit;
Hit hits[80];int nh;
#define B books[bi]
#define S (B->s[at])
#define mint 0x64edbd
#define ink 0x0c1016
#define white 0xe6edf6
#define gray 0x95a4ba
#define line 0x2a3442
#define gold 0xffbf76
#define red 0xff8089
#define blue 0x90c7ff
void box(int,int,int,int,U);
void txt(int,int,int,int,U,const char*);
void edit(char*,int,int);
void disk(int);
int theme,accent,panel;
U inks[]={0xffffff,0x64ff91,0xffda50,0x64edbd,0x72c9ff,0xd1a2ff,0xff9881,0xff91bd};
void prefs(int);
U tint(U c,U scale){
 U v=((c>>16)*30+((c>>8)&255)*59+(c&255)*11)/100;
 if(c==ink)v=0;
 if(c==white)v=250;
 if(c==gray)v=175;
 if(c==line)v=64;
 return (((scale>>16)*v/255)<<16)|((((scale>>8)&255)*v/255)<<8)|((scale&255)*v/255);
}
U paint(U c){
 if(c==mint)return inks[accent];
 if(theme==3)return c;
 if(c==0x1c2b31||c==0x203a38||c==0x39816f||c==0x123831)return tint(c,inks[accent]);
 return tint(c,inks[theme]);
}
#define box(x,y,w,h,c) box(x,y,w,h,paint(c))
#define txt(x,y,n,w,c,s) txt(x,y,n,w,paint(c),s)
int len(const char*s){int n=0;while(s[n])n++;return n;}
void copy(char*d,const char*s){while((*d++=*s++));}
char *num(int n){static char a[14];int i=13;do{a[--i]=48+n%10;n/=10;}while(n||i>11);return a+i;}
void add(int x,int y,int w,int h,int id){hits[nh++]=(Hit){x,y,w,h,id};}
int find(int x,int y){for(int i=nh-1;i>=0;i--){Hit a=hits[i];if(x>=a.x&&y>=a.y&&x<a.x+a.w&&y<a.y+a.h)return a.id;}return -1;}
void card(int x,int y,int w,int h,U c,U bg){box(x+2,y,w-4,h,c);box(x,y+2,w,h-4,c);box(x+1,y+1,w-2,h-2,c);box(x+2,y+1,w-4,h-2,bg);box(x+1,y+2,w-2,h-4,bg);}
void button(int id,int x,int y,int w,const char*s,int on){
 add(x,y,w,38,id);card(x,y,w,38,hover==id||on?mint:line,on?mint:hover==id?0x203a38:0x191f29);txt(x+13,y+10,15,w-21,on?ink:white,s);
}
void cave(int x,int y,int w,int h){
 unsigned seed=879;
 for(int j=0;j<h/4;j++){
 int p=j*100/(h/4);
 U c=(12+p/5)*65536+(23+p*13/10)*256+44+p;
 box(x,y+j*4,w,4,c);}
 for(int i=0;i<125;i++){seed=seed*1664525+1013904223;int a=seed%w;seed=seed*1664525+1013904223;int b=seed%(h*2/3);box(x+a,y+b,2,2,0x8fc9d1);}
 for(int i=-27;i<=27;i+=2){int a=0;while(a*a+i*i<729)a++;box(x+w*63/100-a,y+h*42/100+i,a*2,2,0xbfffe2);}
 for(int k=0;k<3;k++){int t=0;for(int i=0;i<w;i+=4){
 seed=seed*1664525+1013904223;t+=((seed>>16)%5-2)*2;if(t>14)t=14;if(t< -14)t=-14;
 int a=(i+57*k)%232;if(a>116)a=232-a;int b=h* (39-9*k)/100+a/4+t;
 if(b>0)box(x+i,y+h-b,4,b,k==0?0x27596a:k==1?0x163346:0x0b1c29);
 }}
 for(int i=0;i< w;i+=4){int d=i<w/2?i:w-i;seed=seed*1664525+1013904223;
 int a=3+(h*85/(85+d))-h/5+(seed%7)*3;if(a>h)a=h;if(a>0)box(x+i,y,4,a,0x090f18);
 int b=h*66/(75+d)+(seed%6)*2;if(b>h)b=h;box(x+i,y+h-b,4,b,0x090f18);}
 for(int i=0;i<15;i++){int a=x+40+i*17,b=y+h-19-(i*37)%34;for(int j=0;j<6;j++)box(a-2*j,b+4*j,4*j+3,5,0x090f18);}
 int a=x+w*43/100,b=y+h-42;box(a,b,8,9,ink);box(a-3,b+9,14,26,ink);box(a-3,b+10,12,4,gold);box(a+9,b+13,14,4,ink);box(a+20,b+3,3,14,ink);box(a+17,b-4,9,9,0xf99b51);box(a+20,b-8,4,10,0xffdf8e);
}
void palette();
#include "core.h"
void library(){
 char *tabs[]={"Встроенные","Мои игры","Скачанные","Новая игра","Каталог","Облако"};
 box(0,65,264,695,0x11161e);box(263,65,1,695,line);
 txt(26,102,14,206,gray,"БИБЛИОТЕКА");
 for(int i=0;i<6;i++){
 int y=140+i*56+(i>=3?67:0);
 add(16,y,231,47,i>=4?180+i:120+i);
 if(i==page||hover==(i>=4?180+i:120+i)){box(16,y,231,47,0x203539);box(16,y,3,47,mint);}
 txt(32,y+13,17,170,i==page?mint:white,tabs[i]);
 txt(204,y+14,15,40,i==page?mint:gray,i>=3?(i==3?"+":">"):num(i==0?2:i==1?own:downloads));
 }
 box(26,323,207,1,line);txt(26,349,14,220,gray,"МАСТЕРСКАЯ");
 txt(26,695,14,210,gray,"Terminal Quest  0.4.0");
 button(90,1040,13,138,"Цвета   F2",panel);
 txt(311,103,30,550,white,tabs[page]);
 txt(311,154,16,849,gray,page==4?"Выберите историю и скачайте её в библиотеку.":page==5?"Резервные копии через учётную запись Microsoft в Windows.":page==0?"Две истории в комплекте. Выберите квест, чтобы начать.":page==1?"Изменения сохраняются автоматически. Файл .tqw можно экспортировать.":page==2?"Добавьте скачанный файл .tqw с компьютера.":"Придумайте название, затем переходите к первой сцене.");
 int count=page==1?own:page==2?downloads:2;
 if(!page){
 cave(312,207,836,192);
 for(int i=0;i<2;i++){
 int y=423+i*119;
 card(312,y,836,103,line,0x121920);
 txt(335,y+36,19,45,mint,num(i+1));txt(397,y+19,21,460,white,books[i]->name);
 txt(398,y+59,15,528,gray,i?"Купить меч или рискнуть без оружия?":"Зажечь факел или обойти стража?");
 button(130+i,985,y+32,136,built[i].s.started?"Продолжить":"> Играть",i==0);}
 }else if(page==3){
 card(312,213,836,256,line,0x11161e);
 txt(343,248,14,600,gray,"НАЗВАНИЕ КВЕСТА");
 add(343,284,766,54,125);card(343,284,766,54,hover==125?mint:line,ink);
 txt(357,298,19,620,white,title);txt(992,301,14,110,mint,"Изменить");
 button(126,343,384,236,"Создать и открыть",1);
 }else if(page==4){
 button(178,874,103,275,filter?"Показать все":"Только новые",filter);
 for(int i=0,k=0;i<6;i++){
 int has=installed(i)!=0;if(filter&&has)continue;
 int x=310+(k%2)*428,y=202+(k/2)*153;k++;
 card(x,y,414,142,line,0x121920);
 txt(x+15,y+10,19,380,white,titles[i][0]);
 txt(x+15,y+40,18,380,gray,brief[i]);
 txt(x+15,y+108,14,210,mint,titles[i][1]);
 button(170+i,x+252,y+97,148,has?"Играть":"Скачать",!has);}
 }else if(page==5){
 txt(312,224,21,806,white,cloud?"OneDrive  /  папка найдена":"OneDrive  /  папка не найдена");
 txt(312,282,18,813,gray,"Войдите в OneDrive в Windows. По кнопке ниже игры и прогресс копируются в новую папку OneDrive / TerminalQuest.");
 txt(312,370,18,813,gray,"На другом компьютере выберите файл .tqs из этой папки. Проект восстановится отдельной копией.");
 if(cloud)button(180,312,490,257,"Создать копию",1);
 button(181,590,490,242,"Восстановить игру",0);
 }else{
 button(124,918,101,230,page==1?"Открыть проект…":"Добавить файл…",1);
 if(!count){box(312,215,836,1,line);txt(312,265,22,795,white,page==1?"Пока нет проектов":"Нет добавленных игр");
 txt(312,314,16,810,gray,page==1?"Откройте файл .tqw или создайте свою первую историю.":"Загрузите игру из каталога или откройте файл .tqw.");
 if(page==1)button(123,312,375,201,"+ Новая игра",0);}
 Entry*e=head[page];for(int j=0;e&&j<offset;j++)e=e->next;
 for(int i=0;e&&i<5;i++,e=e->next){
 rows[i]=e;int y=202+i*85;
 card(312,y,836,73,line,0x11161e);
 txt(331,y+23,17,475,white,e->s.b.name);
 if(page==1)button(150+i,835,y+17,152,"Редактировать",0);
 button(135+i,998,y+17,137,e->s.started?"Продолжить":"> Играть",0);}
 if(offset)button(165,312,632,140,"< Назад",0);
 if(offset+5<count)button(166,998,632,150,"Дальше >",0);
 }
 box(311,676,837,1,line);
 txt(311,700,15,835,mint,*notice?notice:"Локальная библиотека   /   Автосохранение");
}
void leave(){
 checkpoint();command[0]=0;
 if(mode==2&&preview){mode=0;at=backScene;preview=0;}
 else if(mode==1)mode=0;
 else {home=1;preview=mode=0;}
}
void draw(){
 nh=0;box(0,0,1200,760,ink);box(0,0,1200,65,0x141922);box(0,64,1200,1,line);
 card(22,15,39,35,0x39816f,0x123831);txt(29,21,20,32,mint,">_");
 txt(75,20,19,186,white,"Terminal Quest");txt(260,24,13,70,gray,"WIN64");
 if(home){library();palette();return;}
 button(160,344,13,175,mode==2&&preview?"< В редактор":"< Библиотека",0);
 button(90,1040,13,138,"Цвета   F2",panel);
 box(0,65,277,658,0x11161e);box(276,65,1,658,line);
 txt(23,99,14,236,gray,mode==2?"СЕЙЧАС В ИГРЕ":"ПРОЕКТ");
 txt(23,136,17,233,white,B->name);
 if(mode==2){
 button(3,23,209,230,"Начать заново",0);
 txt(23,305,14,234,gray,"УПРАВЛЕНИЕ");
 txt(23,346,15,236,white,"1–3   Затем Enter");
 txt(23,385,15,236,white,preview?"Esc   В редактор":"Esc   В библиотеку");
 }else{
 button(1,532,13,118,"Редактор",!mode);button(2,661,13,104,"Логика",mode==1);
 button(3,776,13,116,"Тест  F5",0);button(5,902,13,130,"Экспорт",0);
 button(161,23,191,230,"Переименовать",0);
 box(20,255,235,1,line);txt(23,275,13,210,gray,"СЦЕНЫ");txt(224,275,13,36,mint,num(B->n));
 for(int i=0;i<B->n;i++){int y=306+i*39;Scene *a=B->s+i;add(13,y,248,37,20+i);if(i==at||hover==20+i){box(13,y,248,37,0x1c2b31);box(13,y,3,37,mint);}txt(25,y+10,14,31,i==at?mint:gray,num(i+1));txt(59,y+10,14,194,a->end==1?mint:a->end==2?red:i==at?white:gray,a->name);}
 if(B->n<9)button(7,21,672,234,"+  Добавить сцену",0);
 }
 txt(308,92,16,125,mint,"C:\\Quests\\");txt(406,92,16,270,white,B->name);txt(917,92,14,265,gray,mode==2?"play.exe  /interactive":mode?"tree.exe  /links":"edit.exe  /scene");
 box(309,127,856,1,line);
 if(mode==1){
 txt(310,153,23,700,white,"Переходы между сценами");
 for(int i=0;i<B->n;i++){Scene *a=&B->s[i];int y=201+i*55;button(20+i,310,y,254,a->name,i==at);
 txt(581,y+10,16,60,gray,"──>");if(!a->n)txt(634,y+10,15,390,a->end==1?mint:red,a->end==1?"ПОБЕДА":a->end?"ПОРАЖЕНИЕ":"НЕТ ПЕРЕХОДОВ");
 for(int j=0;j<a->n;j++){int to=a->c[j].to;button(20+to,634+j*178,y,170,B->s[to].name,0);}
 }}else{
 cave(310,150,856,180);
 txt(311,355,14,265,mint,mode==2?"// ПРОХОЖДЕНИЕ":"// РЕДАКТОР СЦЕНЫ");
 txt(1030,355,14,84,gray,"СЦЕНА");txt(1100,355,14,30,mint,num(at+1));txt(1128,355,14,18,gray,"/");txt(1145,355,14,25,white,num(B->n));
 txt(309,388,27,788,white,S.name);
 const char *story=bi==1&&at==0&&mode==2?(sword?"У тебя 2 монеты. Тропа ведёт в пещеру.":"У тебя 5 монет. Тропа ведёт в пещеру."):S.body;
 txt(311,438,18,845,0xc5d3e2,story);
 if(!mode){add(309,385,846,41,40);add(309,432,846,83,41);txt(1084,395,14,91,blue,"[правка]");}
 box(310,514,856,1,line);
 txt(311,531,13,400,gray,mode?"ВАШ ВЫБОР":"ДЕЙСТВИЯ И ПЕРЕХОДЫ");
 if(mode&&bi==1&&at==1&&!won&&!dead){button(70,310,559,645,sword?"1   Атаковать мечом":"1   Напасть без оружия",0);button(71,310,607,645,"2   Убежать назад",0);}
 else if(mode&&(S.end||dead)){txt(310,562,22,700,S.end==1?mint:red,S.end==1?"ПОБЕДА":"КОНЕЦ ИГРЫ");button(3,310,609,215,"Начать заново",0);}
 else for(int i=0;i<S.n;i++){int y=557+48*i;Choice c=S.c[i];if(mode&&((bi==1&&at==0&&sword&&!i)||(bi==0&&at==3&&!key&&!i)))continue;
 txt(312,y+9,16,36,mint,num(i+1));button(50+i,351,y,mode?814:527,c.label,0);
 if(!mode){txt(892,y+9,16,36,gray,"→");button(60+i,922,y,202,B->s[c.to].name,0);button(80+i,1129,y,38,"×",0);}
 }
 if(!mode){if(S.n<3&&!S.end)button(8,351,557+48*S.n,230,"+  Добавить выбор",0);if(!S.n)button(9,790,557,365,S.end==1?"Финал: победа":S.end?"Финал: поражение":"Финал: нет",0);}
 }
 box(0,723,1200,37,0x15252a);txt(22,733,14,264,mint,mode==2?"●  Игра запущена":"●  Локальный режим");
 if(compact&&!home&&mode==2){
 box(280,66,920,72,ink);
 card(307,80,855,44,mint,0x11161e);txt(322,90,18,36,mint,">");
 txt(350,91,17,788,white,*command?command:"Введите действие или номер и нажмите Enter");
 button(3,676,13,175,"Начать заново",0);}
 if(mode==2){txt(20,505,15,235,mint,"Команда  /  Enter");card(15,536,243,80,mint,ink);txt(23,546,18,226,white,*command?command:"> _");txt(20,625,18,232,gray,"Например: помощь");}
 if(*notice)txt(309,733,14,680,mint,notice);else txt(309,733,14,670,0xb3c7cf,mode==2?(bi==0?(key?"Инвентарь: факел, ключ":"Инвентарь: факел"):bi==1?(sword?"Инвентарь: меч":"Инвентарь пуст"):"1–3   Выбрать действие"):mode?"Выберите сцену для редактирования":"Нажмите на текст для правки • Цель меняется по клику");
 txt(1010,733,14,172,mint,"UTF-8   /   v0.4.0");palette();
}
#undef box
#undef txt
void palette(){
 if(!panel)return;
 nh=0;add(0,0,1200,760,90);
 box(620,60,550,319,0x060709);
 box(615,55,550,319,0x49515e);box(616,56,548,317,0x141820);
 txt(640,77,19,380,white,"Оформление терминала");
 txt(640,119,14,360,gray,"ТЕМА  /  ТЕКСТ И ФОН");
 char* names[]={"Ч/Б","Зелёный","Жёлтый","Obsidian"};
 for(int i=0;i<4;i++){
 int x=640+i*127;add(x,146,118,42,100+i);
 box(x,146,118,42,i==theme?inks[i]:hover==100+i?gray:line);
 box(x+1,147,116,40,0x080a0d);txt(x+10,157,15,106,inks[i],names[i]);}
 txt(640,212,14,400,gray,"АКЦЕНТ  /  КНОПКИ И ВЫДЕЛЕНИЕ");
 for(int i=0;i<8;i++){
 int x=640+64*i;add(x,240,50,40,110+i);
 box(x,240,50,40,i==accent?white:hover==110+i?gray:line);
 box(x+1,241,48,38,ink);box(x+5,245,40,30,inks[i]);
 if(i==accent)txt(x+13,249,16,32,ink,"OK");}
 txt(640,318,14,340,gray,"Сохраняется при выборе");
 button(90,1018,306,120,"Готово",1);
}
void perform(int id){
 if(id==90){panel=!panel;return;}
 if(id>=100&&id<104){theme=accent=id-100;prefs(1);return;}
 if(id>=110&&id<118){accent=id-110;prefs(1);return;}
 if(panel)return;
 if(id<0)return;
 msg("");command[0]=0;
 if(id>=120&&id<126&&home&&id!=124&&id!=125){page=id-120;offset=0;return;}
 if(id==184||id==185){page=id-180;offset=0;return;}
 if(id==165||id==166){offset+=id==165?-5:5;return;}
 if(id==178){filter=!filter;return;}
 if(id==180||id==181){backup(id-180);return;}
 if(id>=170&&id<176){Entry*e=installed(id-170);if(e)selectEntry(e,2,1);else fetchGame(id-170);return;}
 if(id==124){disk(0);return;}
 if(id==125){edit(title,96,0);return;}
 if(id==126){copy(draft.name,title);Entry*e=append(&draft,1,0);if(e){page=1;selectEntry(e,2,0);copy(title,"Моя история");}return;}
 if(id==130||id==131){selectEntry(&built[id-130],id-130,1);return;}
 if(id>=135&&id<140){selectEntry(rows[id-135],2,1);return;}
 if(id>=150&&id<155){selectEntry(rows[id-150],2,0);return;}
 if(id==160){if(mode==1)mode=0;leave();return;}
 if(id==161){edit(B->name,96,0);return;}
 if(home)return;
 if(id==3&&mode!=2){preview=1;backScene=at;}
 if(id==1||id==2)mode=id-1;
 if(id==3){mode=2;at=key=sword=dead=won=0;}
 if(id==4||id==5)disk(id==5);
 if(id==7&&B->n<9){mode=0;at=B->n++;copy(S.name,"Новая сцена");dirty=1;edit(S.name,96,0);}
 if(id>=20&&id<20+B->n){mode=0;at=id-20;}
 if(id==40)edit(S.name,96,0);
 if(id==41)edit(S.body,640,1);
 if(id==8&&S.n<3){int j=S.n++;copy(S.c[j].label,"Далее");S.c[j].to=(at+1)%B->n;dirty=1;edit(S.c[j].label,192,0);}
 if(id==9){S.end=(S.end+1)%3;dirty=1;}
 if(id>=60&&id<63){int *p=&S.c[id-60].to;*p=(*p+1)%B->n;dirty=1;}
 if(id>=80&&id<83){for(int i=id-80;i+1<S.n;i++)S.c[i]=S.c[i+1];S.n--;dirty=1;}
 if(id==70){if(sword)won=1;else dead=1;}
 if(id==71)at=0;
 if(id>=50&&id<50+S.n){int j=id-50;if(!mode)edit(S.c[j].label,192,0);else{
 if(bi==1&&at==0&&!j)sword=1;
 at=S.c[j].to;if(!bi&&at==2)key=1;}}
}

void action(int id){perform(id);if(!home&&(dirty||mode==2))checkpoint();}
