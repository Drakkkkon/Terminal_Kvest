import sys,zipfile,struct
b=zipfile.ZipFile(sys.argv[1]).read(sys.argv[2] if len(sys.argv)>2 else 'TerminalQuest.exe')
def get(i,t='I'):return struct.unpack_from('<'+t,b,i)[0]
p=get(60)
assert b[p:p+6]==b'PE\0\0\x64\x86'
o=p+24
assert get(o,'H')==523 and get(o+68,'H')==2
end=4096
for j in range(get(p+6,'H')):
 i=o+get(p+20,'H')+40*j
 size,r,n,offset=struct.unpack_from('<4I',b,i+8)
 assert r==end,('gap',r-end)
 assert offset+n<=len(b)
 end=r+((size+4095)&~4095)
 if b[i:i+5]==b'.text':assert r<=get(o+16)<r+size
 if b[i:i+6]==b'.idata':base=r;off=offset;limit=r+size
assert end==get(o+56)
def at(r):
 assert base<=r<limit
 return off+r-base
def string(r):return b[at(r):].split(b'\0')[0].decode('ascii')
d=at(get(o+120));count=0
while get(d):
 name=string(get(d+12));a=at(get(d));c=at(get(d+16))
 while get(a,'Q'):
  assert get(a,'Q')==get(c,'Q')
  assert string(get(a,'Q')+2).isidentifier()
  count+=1;a+=8;c+=8
 assert not get(c,'Q')
 d+=20
print('PASS x64 GUI',count,'imports')
