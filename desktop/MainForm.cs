using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace TerminalQuest
{
    /// <summary>Окно игры. Интерфейс и правила общие с Android и лежат в папке www.</summary>
    class MainForm : Form
    {
        public const string Caption = "Terminal Quest";
        const string Host = "https://app.terminalquest.example/";
        readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.FromArgb(0xAB, 0xA6, 0x95) };
        readonly JavaScriptSerializer json = new JavaScriptSerializer { MaxJsonLength = 200_000_000 };
        readonly Downloader downloader = new Downloader(Path.Combine(Program.Data, "cache"));
        readonly string www = Path.GetFullPath(Path.Combine(Program.AppFolder, "www"));
        bool full; FormWindowState before; Rectangle place;

        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr h, int what, ref int value, int size);

        public MainForm()
        {
            Text = Caption;
            BackColor = web.DefaultBackgroundColor;
            AutoScaleMode = AutoScaleMode.Dpi;
            MinimumSize = new Size(480, 420);
            KeyPreview = true;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { /* значок необязателен */ }
            Controls.Add(web);
            RestorePlace();
            Load += async (s, e) => await Start();
            FormClosing += (s, e) => SavePlace();
        }

        async Task Start()
        {
            try
            {
                // порт отладки открывается только на стенде, где задана эта переменная
                var port = Environment.GetEnvironmentVariable("TERMINAL_QUEST_TEST_PORT");
                var options = new CoreWebView2EnvironmentOptions(int.TryParse(port, out int number) ? "--remote-debugging-port=" + number : null) { AreBrowserExtensionsEnabled = false };
                var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Program.Data, "web"), options);
                await web.EnsureCoreWebView2Async(env);
            }
            catch (WebView2RuntimeNotFoundException)
            {
                MessageBox.Show("Для игры нужен компонент Microsoft Edge WebView2. В Windows 11 он есть сразу, но на этом компьютере его удалили.\n\nУстановите «WebView2 Runtime» с сайта Microsoft и запустите игру снова.", Caption, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Environment.ExitCode = 2; Close(); return;
            }
            var core = web.CoreWebView2;
            var set = core.Settings;
            set.AreDevToolsEnabled = false; set.AreDefaultContextMenusEnabled = false; set.IsStatusBarEnabled = false; set.IsZoomControlEnabled = false;
            set.AreBrowserAcceleratorKeysEnabled = false; set.IsPasswordAutosaveEnabled = false; set.IsGeneralAutofillEnabled = false; set.IsSwipeNavigationEnabled = false;
            set.AreHostObjectsAllowed = false;
            core.AddWebResourceRequestedFilter(Host + "*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += Serve;
            // страница никуда не уходит, поэтому мост виден только ей
            core.NavigationStarting += (s, e) => { if (!e.Uri.StartsWith(Host, StringComparison.Ordinal)) e.Cancel = true; };
            core.FrameNavigationStarting += (s, e) => { if (!e.Uri.StartsWith(Host, StringComparison.Ordinal)) e.Cancel = true; };
            core.NewWindowRequested += (s, e) => e.Handled = true;
            core.PermissionRequested += (s, e) => e.State = CoreWebView2PermissionState.Deny;
            core.DownloadStarting += (s, e) => e.Cancel = true;
            core.WebMessageReceived += Message;
            core.ProcessFailed += (s, e) =>
            {
                Program.Log("страница", e.ProcessFailedKind + " " + e.Reason);
                // прогресс записан после каждого шага, поэтому страницу можно просто открыть заново
                if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.RenderProcessExited) BeginInvoke((Action)(() => core.Navigate(Host + "index.html")));
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync(Bridge());
            core.Navigate(Host + "index.html");
            web.Focus();
        }

        string Bridge()
        {
            var old = new List<object>();
            try
            {
                foreach (var f in new DirectoryInfo(Program.Data).GetFiles("*.tqs").Take(2000))
                    if (f.Length == 12120) old.Add(new { name = f.Name, data = Convert.ToBase64String(File.ReadAllBytes(f.FullName)) });
            }
            catch (Exception e) { Program.Log("старые сохранения", e); }
            return @"if(location.origin===" + json.Serialize(Host.TrimEnd('/')) + @"&&window===top){(function(){
var p=function(t,a){chrome.webview.postMessage(JSON.stringify({t:t,a:a}))};
window.Desktop={version:function(){return " + json.Serialize(Program.Version) + @"},versionCode:function(){return " + Program.VersionCode + @"},
colors:function(){},saveFile:function(n,c){p('save',[n,c])},download:function(i,u){p('download',[String(i),u])},release:function(i){p('release',[String(i)])},
playHtml:function(i,h){p('twine',[i,h])},update:function(u,h){p('update',[u,h])},quit:function(){p('quit',[])},old:function(){return " + json.Serialize(old) + @"}};
addEventListener('keydown',function(e){if(e.key==='F11'||(e.altKey&&e.key==='Enter')){e.preventDefault();p('full',[])}});})()}";
        }

        void Serve(object s, CoreWebView2WebResourceRequestedEventArgs e)
        {
            var env = web.CoreWebView2.Environment;
            try
            {
                var path = Uri.UnescapeDataString(new Uri(e.Request.Uri).AbsolutePath.TrimStart('/'));
                string file, type = "application/octet-stream";
                if (path.StartsWith("__dl/")) file = int.TryParse(path.Substring(5), out int id) ? downloader.FileOf(id) : "";
                else
                {
                    file = Path.GetFullPath(Path.Combine(www, path));
                    if (!file.StartsWith(www + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)) file = "";
                    switch (Path.GetExtension(path).ToLowerInvariant())
                    {
                        case ".html": type = "text/html; charset=utf-8"; break;
                        case ".js": type = "text/javascript; charset=utf-8"; break;
                        case ".css": type = "text/css; charset=utf-8"; break;
                        case ".wasm": type = "application/wasm"; break;
                        case ".png": type = "image/png"; break;
                        case ".woff2": type = "font/woff2"; break;
                        case ".ttf": type = "font/ttf"; break;
                    }
                }
                e.Response = File.Exists(file)
                    ? env.CreateWebResourceResponse(new MemoryStream(File.ReadAllBytes(file)), 200, "OK", "Content-Type: " + type + "\r\nCache-Control: no-cache\r\nX-Content-Type-Options: nosniff")
                    : env.CreateWebResourceResponse(null, 404, "Not Found", "");
            }
            catch (Exception x) { Program.Log("файл " + e.Request.Uri, x); e.Response = env.CreateWebResourceResponse(null, 500, "Error", ""); }
        }

        async void Message(object s, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!e.Source.StartsWith(Host, StringComparison.Ordinal)) return;
            try
            {
                var m = json.Deserialize<Dictionary<string, object>>(e.TryGetWebMessageAsString());
                var a = ((System.Collections.ArrayList)m["a"]).Cast<object>().Select(x => x as string ?? "").ToArray();
                switch ((string)m["t"])
                {
                    case "quit": Close(); break;
                    case "full": Full(); break;
                    case "save": Save(a[0], a[1]); break;
                    case "release": downloader.Release(int.Parse(a[0])); break;
                    case "download":
                        var r = await downloader.Get(int.Parse(a[0]), a[1]);
                        Call("appDownloaded", int.Parse(a[0]), r.Error, r.Name); break;
                    case "twine": await TwineForm.Open(this, a[0], a[1]); break;
                    case "update": await Update(a[0], a[1]); break;
                }
            }
            catch (Exception x) { Program.Log("команда окна", x); }
        }

        void Call(string f, params object[] args)
        {
            if (!IsDisposed && web.CoreWebView2 != null) _ = web.CoreWebView2.ExecuteScriptAsync("window." + f + "(" + string.Join(",", args.Select(x => json.Serialize(x))) + ")");
        }

        void Save(string name, string content)
        {
            foreach (var c in Path.GetInvalidFileNameChars()) name = name.Replace(c, '_');
            using (var d = new SaveFileDialog { FileName = name, Filter = "Все файлы (*.*)|*.*", OverwritePrompt = true })
            {
                if (d.ShowDialog(this) != DialogResult.OK) return;
                try
                {
                    // сначала новый файл целиком, потом замена: обрыв не портит прежнюю копию
                    var temp = d.FileName + ".tmp";
                    File.WriteAllText(temp, content, new UTF8Encoding(false));
                    if (File.Exists(d.FileName)) File.Replace(temp, d.FileName, null); else File.Move(temp, d.FileName);
                }
                catch (Exception x) { MessageBox.Show(this, "Не удалось сохранить файл: " + x.Message, Caption, MessageBoxButtons.OK, MessageBoxIcon.Warning); }
            }
        }

        async Task Update(string url, string sha)
        {
            const string source = "https://raw.githubusercontent.com/Drakkkkon/maymani/";
            if (!url.StartsWith(source, StringComparison.Ordinal) || url.Contains("..") || url.Contains("%")) { Call("appUpdate", "error", "неверный адрес обновления"); return; }
            var r = await downloader.Get(0, url);
            if (r.Error == "" && !Downloader.Sha256(downloader.FileOf(0)).Equals(sha, StringComparison.OrdinalIgnoreCase)) r.Error = "файл повреждён, попробуйте ещё раз";
            if (r.Error != "") { downloader.Release(0); Call("appUpdate", "error", r.Error); return; }
            var setup = Path.Combine(Program.Data, "cache", "TerminalQuest-Setup.exe");
            File.Copy(downloader.FileOf(0), setup, true); downloader.Release(0);
            Process.Start(new ProcessStartInfo(setup) { UseShellExecute = true });
            Close();
        }

        void Full()
        {
            if (!full) { before = WindowState; place = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds; full = true; FormBorderStyle = FormBorderStyle.None; WindowState = FormWindowState.Normal; Bounds = Screen.FromControl(this).Bounds; }
            else { full = false; FormBorderStyle = FormBorderStyle.Sizable; Bounds = place; WindowState = before; }
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            try { int color = 0x95A6AB; DwmSetWindowAttribute(Handle, 35, ref color, 4); } catch { /* цвет заголовка есть только в Windows 11 */ }
        }

        string PlaceFile => Path.Combine(Program.Data, "window.txt");
        void RestorePlace()
        {
            var area = Screen.PrimaryScreen.WorkingArea;
            StartPosition = FormStartPosition.CenterScreen;
            Size = new Size(Math.Min(area.Width * 9 / 10, area.Width >= 2400 ? 2100 : 1440), Math.Min(area.Height * 9 / 10, area.Width >= 2400 ? 1350 : 900));
            try
            {
                var v = File.ReadAllText(PlaceFile).Split(' ').Select(int.Parse).ToArray();
                var r = new Rectangle(v[0], v[1], v[2], v[3]);
                // окно могло остаться на отключённом мониторе
                if (r.Width < 400 || r.Height < 300 || !Screen.AllScreens.Any(x => { var i = Rectangle.Intersect(x.WorkingArea, r); return i.Width > 200 && i.Height > 150; })) return;
                StartPosition = FormStartPosition.Manual; Bounds = r;
                if (v[4] == 1) WindowState = FormWindowState.Maximized;
            }
            catch { /* первого размера достаточно */ }
        }
        void SavePlace()
        {
            try
            {
                var r = full ? place : WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
                File.WriteAllText(PlaceFile, r.X + " " + r.Y + " " + r.Width + " " + r.Height + " " + ((full ? before : WindowState) == FormWindowState.Maximized ? 1 : 0));
            }
            catch { /* не страшно */ }
        }
    }
}
