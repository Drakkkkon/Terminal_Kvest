using System;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;

namespace TerminalQuest
{
    /// <summary>Запуск: одна копия игры, папка данных, запись о сбое.</summary>
    static class Program
    {
        public const string Version = "1.6.0-rc1";
        public const int VersionCode = 12;
        public static string AppFolder = AppDomain.CurrentDomain.BaseDirectory;
        public static string Data;

        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int how);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string title);

        [STAThread]
        static int Main(string[] args)
        {
            // рядом с переносной версией лежит portable.txt: тогда данные остаются в её папке
            var home = File.Exists(Path.Combine(AppFolder, "portable.txt")) ? Path.Combine(AppFolder, "data")
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "TerminalQuest");
            Data = home;
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            var name = "Local\\TerminalQuest-" + home.ToLowerInvariant().GetHashCode().ToString("x");
            using (var one = new Mutex(true, name, out bool first))
            {
                if (!first)
                {
                    var other = FindWindow(null, MainForm.Caption);
                    if (other != IntPtr.Zero) { ShowWindow(other, 9); SetForegroundWindow(other); }
                    return 0;
                }
                AppDomain.CurrentDomain.UnhandledException += (s, e) => Log("сбой", e.ExceptionObject);
                Application.ThreadException += (s, e) => { Log("ошибка окна", e.Exception); MessageBox.Show("Что-то пошло не так: " + e.Exception.Message + "\n\nИгра продолжит работу. Подробности записаны в errors.log.", MainForm.Caption, MessageBoxButtons.OK, MessageBoxIcon.Warning); };
                try { Directory.CreateDirectory(home); }
                catch (Exception e) { MessageBox.Show("Нет доступа к папке данных:\n" + home + "\n\n" + e.Message, MainForm.Caption, MessageBoxButtons.OK, MessageBoxIcon.Error); return 1; }
                using (var f = new MainForm()) Application.Run(f);
                GC.KeepAlive(one);
            }
            return Environment.ExitCode;
        }

        public static void Log(string what, object e)
        {
            try
            {
                var f = Path.Combine(Data, "errors.log");
                if (File.Exists(f) && new FileInfo(f).Length > 500000) File.Delete(f);
                File.AppendAllText(f, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss ") + Version + " " + what + ": " + e + "\r\n");
            }
            catch { /* журнал не должен мешать игре */ }
        }
    }
}
