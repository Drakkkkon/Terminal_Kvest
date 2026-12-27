#include "quest.c"
#include <stdio.h>
#include <assert.h>
typedef void *P;
extern P cairo_image_surface_create(int,int,int),cairo_create(P);
extern void cairo_rectangle(P,double,double,double,double),cairo_set_source_rgb(P,double,double,double),cairo_fill(P),cairo_select_font_face(P,char*,int,int),cairo_set_font_size(P,double),cairo_move_to(P,double,double),cairo_show_text(P,const char*),cairo_text_extents(P,const char*,double*),cairo_surface_write_to_png(P,const char*);
P dc,sf;
void color(U c){cairo_set_source_rgb(dc,(c>>16)/255.,(c>>8&255)/255.,(c&255)/255.);}
void box(int x,int y,int w,int h,U c){color(c);cairo_rectangle(dc,x,y,w,h);cairo_fill(dc);}
void txt(int x,int y,int n,int w,U c,const char*s){
 color(c);cairo_select_font_face(dc,"DejaVu Sans Mono",0,n>=19);cairo_set_font_size(dc,n);int start=x;
 char b[768];double z[6];int l=0;
 while(*s){int t=0;while(s[t]&&s[t]!=' '&&s[t]!='\n')t++;if(s[t]==' ')t++;
 for(int i=0;i<t;i++)b[i]=s[i];b[t]=0;cairo_text_extents(dc,b,z);
 if(x+z[4]>start+w+2&&x>start){if(n!=18)break;x=start;y+=23;}
 cairo_move_to(dc,x,y+n-1);cairo_show_text(dc,b);x+=z[4];s+=t;if(*s=='\n'){s++;x=start;y+=23;}if(++l>100)break;}
}
int saved;void prefs(int save){if(save)saved=theme*8+accent;}
void edit(char*a,int n,int m){}void disk(int s){}
void snap(char*p){draw();cairo_surface_write_to_png(sf,p);}
void click(int x,int y){int i=find(x,y);assert(i>=0);action(i);draw();}
#include <stdlib.h>
#include <string.h>
Entry *allocate(){return calloc(1,sizeof(Entry));}
int persist(Entry*e){return 1;}
void backup(int a){}
void fetchGame(int i){
 char p[]="catalog/0.txt";p[8]+=i;FILE*f=fopen(p,"rb");assert(f);
 char b[4097]={0};fread(b,1,4096,f);fclose(f);assert(parseGame(b,i));}
void type(char*s){copy(command,s);submit();draw();}
int main(){
 built[0].s.b=book0;built[1].s.b=book1;
 sf=cairo_image_surface_create(1,1200,760);dc=cairo_create(sf);draw();
 click(1010,470);assert(mode==2&&!home);
 copy(command,"зажечь факел");snap("/mnt/data/TQ04-Command.png");
 compact=1;draw();assert(find(705,30)==3);compact=0;draw();
 type("ЗАЖЕЧЬ ФАКЕЛ");assert(at==1);type("1");assert(key);type("1");type("2");type("1");assert(S.end==1);
 click(376,24);assert(home);click(1010,591);type("1");type("2");type("мечом");type("2");assert(S.end==1);
 type("выход");assert(home);click(1010,470);assert(S.end==1);type("заново");assert(!at);type("выход");
 click(65,447);assert(page==4);accent=4;snap("/mnt/data/TQ04-Catalog.png");
 for(int i=0;i<6;i++){action(170+i);assert(installed(i));action(170+i);draw();assert(mode==2);type(i%2?"2":"1");assert(at==1);type(i==1||i==2||i==5?"2":"1");assert(S.end==1);type("выход");}
 assert(downloads==6);
 click(68,270);assert(page==2);click(1070,642);assert(offset==5);click(1060,231);assert(mode==2);type("выход");
 for(int i=0;i<105;i++){action(123);action(126);assert(bi==2);action(7);assert(at==1);action(3);leave();assert(at==1&&!mode);leave();}
 assert(own==105);draw();click(882,240);assert(B->n==2&&!home);leave();
 for(int t=0;t<4;t++)for(int a=0;a<8;a++){action(90);action(100+t);action(110+a);action(90);assert(saved==8*t+a);draw();}
 puts("PASS");}
