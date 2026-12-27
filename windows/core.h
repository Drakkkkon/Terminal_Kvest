#include "catalog.h"
typedef struct {Book b;int scene,k,sw,d,w,kind,cat,started;} Save;
typedef struct Entry {Save s;W file[300];struct Entry *next;} Entry;
Entry built[2],*head[3],*rows[5],*active;
int offset,filter,cloud;
char command[196],notice[200];
Entry *allocate(void);
int persist(Entry*);
void fetchGame(int);
void backup(int);
void action(int);
void msg(const char*s){copy(notice,s);}
int valid(Book*p){
 if(p->n<1||p->n>9||p->name[95]||!p->name[0])return 0;
 for(int i=0;i<p->n;i++){Scene*s=p->s+i;if(s->name[95]||s->body[639]||s->n<0||s->n>3||s->end<0||s->end>2)return 0;
 for(int k=0;k<s->n;k++)if(s->c[k].label[191]||s->c[k].to<0||s->c[k].to>=p->n)return 0;}
 return 1;
}
void linkEntry(Entry*e){
 int k=e->s.kind;e->next=head[k];head[k]=e;if(k==1)own++;else downloads++;
}
Entry *append(Book*p,int kind,int cat){
 if(!valid(p))return 0;
 Entry*e=allocate();if(!e){msg("Недостаточно памяти");return 0;}
 e->s.b=*p;e->s.kind=kind;e->s.cat=cat;
 if(!persist(e)){msg("Ошибка записи библиотеки");return 0;}
 linkEntry(e);offset=0;return e;
}
void importBook(Book*p){append(p,page,0);}
void checkpoint(){
 if(!active||home)return;
 if(mode==2&&!preview){
 Save*s=&active->s;s->scene=at;s->k=key;s->sw=sword;s->d=dead;s->w=won;s->started=1;
 }else if(!dirty)return;
 if(persist(active))dirty=0;else{dirty=1;msg("Ошибка записи. Проверьте свободное место.");}
}
void selectEntry(Entry*e,int index,int play){
 active=e;bi=index;books[bi]=&e->s.b;home=preview=0;mode=play?2:0;Save*s=&e->s;
 at=play?s->scene:0;key=s->k;sword=s->sw;dead=s->d;won=s->w;command[0]=0;
}
Entry *installed(int id){for(Entry*e=head[2];e;e=e->next)if(e->s.cat==id+1)return e;return 0;}
int parseGame(char*data,int id){
 char*l[11];int n=0;
 for(char*p=data;*p&&n<11;){l[n++]=p;while(*p&&*p!='\n')p++;if(*p)*p++=0;}
 if(n!=11)return 0;
 for(int i=0;i<11;i++)if(!*l[i]||len(l[i])>=(i==0?96:i==2||i==3||i==5||i==6?192:640))return 0;
 static Book t;t=draft;t.n=4;copy(t.name,l[0]);
 for(int i=0;i<4;i++){Scene*s=t.s+i;copy(s->name,i==0?"Начало":i==1?"Решение":i==2?"Развязка":"Финал");copy(s->body,l[i<2?1+3*i:i+5]);
 if(i>1){s->end=i-1;continue;}s->n=2;
 for(int j=0;j<2;j++){copy(s->c[j].label,l[2+i*3+j]);s->c[j].to=l[9+i][0]==48+j?1+i:3;}}
 return append(&t,2,id+1)!=0;
}
int norm(const char*src,char*out){
 int i=0;while(*src&&i<191){U c=(unsigned char)*src++;
 if((c==208||c==209)&&*src){c=(c-192)*64+(*src++&63);if(c==1025||c==1105)c=1077;if(c>=1040&&c<=1071)c+=32;if(c<1072||c>1103)continue;c=c-1072+128;}
 else if(c>='A'&&c<='Z')c+=32;
 else if(!(c>='a'&&c<='z')&&!(c>='0'&&c<='9')){if(!i||out[i-1]==' ')continue;c=' ';}
 out[i++]=c;}
 if(i&&out[i-1]==' ')i--;out[i]=0;return i;
}
int matches(const char*label,const char*q){
 char a[196];norm(label,a);
 for(int i=0;a[i];i++)if(!i||a[i-1]==' '){int j=0;while(q[j]&&q[j]==a[i+j])j++;if(!q[j]&&(!a[i+j]||a[i+j]==' '))return 1;}return 0;
}
void submit(){
 char q[196];int n=norm(command,q);command[0]=0;if(!n)return;
 if(matches("помощь",q)){msg("Введите номер или слова из ответа. Команды: заново, выход.");return;}
 if(matches("выход",q)){action(160);return;}
 if(matches("заново",q)){action(3);return;}
 int choice=-1;
 for(int i=0;i<nh;i++){int id=hits[i].id;if(!((id>=50&&id<=52)||id==70||id==71))continue;
 const char*l=id==70?(sword?"Атаковать мечом":"Напасть без оружия"):id==71?"Убежать назад":S.c[id-50].label;
 if((n==1&&q[0]==49+id%10)||matches(l,q)){
 if(choice!=-1){msg("Подходит несколько действий. Уточните номер.");return;}choice=id;}}
 if(choice<0)msg("Действие недоступно. Введите номер или часть ответа.");else action(choice);
}
