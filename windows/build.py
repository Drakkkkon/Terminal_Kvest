import subprocess as sp
dll={'shell32':'ShellExecuteW','ole32':'CoCreateGuid CoInitializeEx CoCreateInstance','wininet':'InternetOpenW InternetSetOptionW InternetOpenUrlW HttpQueryInfoW InternetReadFile InternetCloseHandle','advapi32':'RegSetKeyValueW RegGetValueW RegDeleteKeyW','kernel32':'GetCommandLineW GetModuleFileNameW GetProcessHeap HeapAlloc GetEnvironmentVariableW FlushFileBuffers MoveFileExW DeleteFileW CreateDirectoryW FindFirstFileW FindNextFileW FindClose lstrcmpW GetModuleHandleW ExitProcess CreateFileW ReadFile WriteFile CloseHandle MultiByteToWideChar WideCharToMultiByte','user32':'MessageBoxW FillRect DrawTextW CreateWindowExW SendMessageW SetFocus DestroyWindow GetWindowTextW InvalidateRect PostQuitMessage BeginPaint EndPaint DefWindowProcW SetProcessDPIAware LoadIconW LoadCursorW RegisterClassW GetSystemMetrics ShowWindow GetMessageW TranslateMessage DispatchMessageW','gdi32':'CreateSolidBrush DeleteObject CreateFontW SelectObject SetTextColor CreateCompatibleDC CreateCompatibleBitmap SetBkMode SetStretchBltMode StretchBlt DeleteDC','dwmapi':'DwmSetWindowAttribute','comdlg32':'GetOpenFileNameW GetSaveFileNameW'}
h=open('api.h','w');a=open('api.s','w')
def put(t):print(t,file=a)
for d,v in dll.items():
 for f in v.split():
  print('extern I '+f+'('+{'ShellExecuteW':'I,W*,W*,I,W*,int','InternetOpenUrlW':'I,W*,I,U,U,I','RegGetValueW':'I,W*,W*,U,U*,U*,U*','RegSetKeyValueW':'I,W*,W*,U,U*,U','CreateWindowExW':'I,W*,W*,U,int,int,int,int,I,I,I,I','CreateFileW':'W*,U,U,I,U,U,I','WriteFile':'I,void*,U,U*,I','ReadFile':'I,void*,U,U*,I','WideCharToMultiByte':'U,U,W*,int,char*,int,I,I','MultiByteToWideChar':'U,U,const char*,int,W*,int','CreateFontW':'int,int,int,int,int,U,U,U,U,U,U,U,U,W*'}.get(f,'')+');',file=h);put(f'.global {f}\n{f}: jmp *i{f}(%rip)')
put('.section .idata$2,"aw"\nbase:')
for d in dll:put(f'.long t{d}-base+0x1000,0,0,n{d}-base+0x1000,p{d}-base+0x1000')
put('.zero 20\n.balign 8')
for d,v in dll.items():
 for t in 'tp':
  put(t+d+':')
  for f in v.split():
   if t=='p':put('i'+f+':')
   put(f'.long s{f}-base+0x1000,0')
  put('.quad 0')
for d,v in dll.items():
 put(f'n{d}: .asciz "{d}.dll"')
 for f in v.split():put(f'.balign 2\ns{f}: .short 0\n.asciz "{f}"')
a.close();h.close()
import sys
setup='setup' in sys.argv
if setup:
 open('embed.s','w').write('.data\n.global payload,payload_end\npayload:\n.incbin "TerminalQuest.exe"\npayload_end:\n')
 sp.run(['as','-o','embed.o','embed.s'],check=True)
for c in ['as -o api.o api.s','gcc -Os -mabi=ms -mno-red-zone -maccumulate-outgoing-args -fshort-wchar -fno-asynchronous-unwind-tables -fno-ident -ffreestanding -fno-stack-protector -fno-jump-tables -c win.c','ld -mi386pep --image-base 0x400000 --subsystem windows -e start -o TerminalQuest.exe win.o api.o']:
 if setup:c=c.replace('win.c','setup.c').replace('win.o','setup.o embed.o').replace('TerminalQuest.exe','TerminalQuest-Setup-0.4.0.exe')
 sp.run(c.split(),check=True)
# Use the actual import section assigned by the linker.
import struct
def sections():
 b=open('TerminalQuest-Setup-0.4.0.exe' if setup else 'TerminalQuest.exe','rb').read()
 u=lambda i:struct.unpack_from('<I',b,i)[0]
 h=u(60); o=h+24; a=u(o+32)
 pos=lambda x:(x+a-1)//a*a
 end=pos(u(o+60))
 for j in range(struct.unpack_from('<H',b,h+6)[0]):
  i=o+struct.unpack_from('<H',b,h+20)[0]+40*j
  name=b[i:i+8].rstrip(b'\0')
  assert u(i+12)==end,(name,end,u(i+12))
  if name==b'.idata': rva=end
  end+=pos(max(u(i+8),u(i+16)))
 assert end==u(o+56) and rva==u(o+120)
 return rva
rva=sections()
s=open('api.s').read().replace('-base+0x1000','-base+'+hex(rva))
open('api.s','w').write(s)
sp.run('as -o api.o api.s'.split(),check=True)
sp.run(c.split(),check=True)
assert sections()==rva
report=sp.check_output(['objdump','-p','TerminalQuest-Setup-0.4.0.exe' if setup else 'TerminalQuest.exe'],text=True)
for d,fs in dll.items():
 assert 'DLL Name: '+d+'.dll' in report
 for f in fs.split():assert '  '+f+'\n' in report
print('PE OK',hex(rva))
