import JSZip from 'jszip';

export type ExampleTargetMode = 'console' | 'form' | 'website';

export type SdkLanguageId =
  | 'csharp'
  | 'cpp'
  | 'python'
  | 'java'
  | 'javascript'
  | 'php'
  | 'go'
  | 'rust';

export interface ExampleCredentials {
  appName: string;
  appId: string;
  appSecret: string;
  version: string;
  apiBaseUrl: string;
}

export interface LanguageBundle {
  id: SdkLanguageId;
  label: string;
  shortExt: string;
  zipFileName: string;
  sdkFileName: string;
  sdkCode: string;
  configFileName: string;
  configCode: string;
  examples: Record<
    ExampleTargetMode,
    {
      title: string;
      fileName: string;
      description: string;
      code: string;
    }
  >;
  readme: string;
}

export const LANGUAGE_META: { id: SdkLanguageId; label: string; ext: string }[] = [
  { id: 'csharp', label: 'C#', ext: '.cs' },
  { id: 'cpp', label: 'C++', ext: '.cpp' },
  { id: 'python', label: 'Python', ext: '.py' },
  { id: 'java', label: 'Java', ext: '.java' },
  { id: 'javascript', label: 'JavaScript / TS', ext: '.js' },
  { id: 'php', label: 'PHP', ext: '.php' },
  { id: 'go', label: 'Go', ext: '.go' },
  { id: 'rust', label: 'Rust', ext: '.rs' },
];

export function buildLanguageBundle(
  lang: SdkLanguageId,
  creds: ExampleCredentials
): LanguageBundle {
  const { appName, appId, appSecret, version, apiBaseUrl } = creds;

  switch (lang) {
    case 'python': {
      const sdkCode = `import hashlib
import hmac
import json
import platform
import secrets
import time
import urllib.error
import urllib.request
import uuid


class DragoAuthClient:
    def __init__(self, name: str, app_id: str, app_secret: str, version: str, base_url: str):
        self.name = name
        self.app_id = app_id
        self.app_secret = app_secret
        self.version = version
        self.base_url = base_url.rstrip("/")
        self.session_id = None
        self.session_key = None

    @staticmethod
    def get_hwid() -> str:
        raw = f"{platform.node()}-{platform.machine()}-{uuid.getnode()}"
        return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:32]

    def _post(self, path: str, body: dict) -> dict:
        req = urllib.request.Request(
            f"{self.base_url}{path}",
            data=json.dumps(body).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="ignore")
            try:
                msg = json.loads(err_body).get("error", err_body)
            except Exception:
                msg = err_body or str(exc)
            raise RuntimeError(msg)

    def _sign(self, payload_str: str) -> tuple[int, str, str]:
        if not self.session_id or not self.session_key:
            raise RuntimeError("Call init() before making authenticated requests.")
        ts = int(time.time())
        nonce = secrets.token_hex(12)
        message = f"{ts}.{nonce}.{payload_str}".encode("utf-8")
        sig = hmac.new(self.session_key.encode("utf-8"), message, hashlib.sha256).hexdigest()
        return ts, nonce, sig

    def init(self) -> dict:
        res = self._post(
            "/init",
            {
                "appId": self.app_id,
                "appSecret": self.app_secret,
                "name": self.name,
                "version": self.version,
            },
        )
        self.session_id = res["data"]["sessionId"]
        self.session_key = res["data"]["sessionKey"]
        return res["data"]

    def login(self, username: str, password: str, hwid: str | None = None) -> dict:
        hw = hwid or self.get_hwid()
        ts, nonce, sig = self._sign(f"{username}:{hw}")
        return self._post(
            "/login",
            {
                "sessionId": self.session_id,
                "timestamp": ts,
                "nonce": nonce,
                "signature": sig,
                "username": username,
                "password": password,
                "hwid": hw,
            },
        )["data"]

    def register(self, username: str, password: str, license_key: str, hwid: str | None = None) -> dict:
        hw = hwid or self.get_hwid()
        return self._post(
            "/register",
            {
                "sessionId": self.session_id,
                "username": username,
                "password": password,
                "licenseKey": license_key,
                "hwid": hw,
            },
        )["data"]

    def license_only(self, license_key: str, hwid: str | None = None) -> dict:
        hw = hwid or self.get_hwid()
        ts, nonce, sig = self._sign(f"{license_key}:{hw}")
        return self._post(
            "/license",
            {
                "sessionId": self.session_id,
                "timestamp": ts,
                "nonce": nonce,
                "signature": sig,
                "key": license_key,
                "hwid": hw,
            },
        )["data"]
`;

      return {
        id: 'python',
        label: 'Python',
        shortExt: '.py',
        zipFileName: 'drago-auth-python-example.zip',
        sdkFileName: 'drago_auth.py',
        sdkCode,
        configFileName: 'requirements.txt',
        configCode: '# Console & Tkinter Form use Python 3 standard library only.\n# Install Flask for the Website example:\nflask>=3.0.0\n',
        examples: {
          console: {
            title: 'Python Console App (CLI)',
            fileName: 'console_example.py',
            description: 'Zero external dependencies. Copy, paste, and run in terminal.',
            code: `from drago_auth import DragoAuthClient

drago = DragoAuthClient(
    name="${appName}",
    app_id="${appId}",
    app_secret="${appSecret}",
    version="${version}",
    base_url="${apiBaseUrl}",
)

print("Connecting to DRAGO AUTH...")
drago.init()
print("Connected! Session:", drago.session_id)

print("\\n[1] Login (Username + Password)")
print("[2] Register (Username + Password + License)")
print("[3] License Key Only")
choice = input("Select option: ").strip()

try:
    if choice == "1":
        user = input("Username: ")
        pwd = input("Password: ")
        res = drago.login(user, pwd)
        print("Welcome,", res["username"], "| Expires:", res["expiresAt"] or "Lifetime")
    elif choice == "2":
        user = input("Username: ")
        pwd = input("Password: ")
        key = input("License Key: ")
        res = drago.register(user, pwd, key)
        print("Registered!", res["username"], "| Expires:", res["expiresAt"] or "Lifetime")
    elif choice == "3":
        key = input("License Key: ")
        res = drago.license_only(key)
        print("License Verified! Type:", res["type"], "| Expires:", res["expiresAt"] or "Lifetime")
except Exception as err:
    print("Auth Error:", err)
`,
          },
          form: {
            title: 'Python Desktop Form (Tkinter GUI)',
            fileName: 'form_example.py',
            description: 'Dark cybersecurity desktop login & license window using built-in tkinter.',
            code: `import tkinter as tk
from tkinter import messagebox
from drago_auth import DragoAuthClient

drago = DragoAuthClient(
    name="${appName}",
    app_id="${appId}",
    app_secret="${appSecret}",
    version="${version}",
    base_url="${apiBaseUrl}",
)
drago.init()

root = tk.Tk()
root.title("${appName} — DRAGO AUTH")
root.geometry("420x360")
root.configure(bg="#080808")

tk.Label(root, text="${appName}", fg="#FF233F", bg="#080808", font=("Segoe UI", 16, "bold")).pack(pady=(20, 4))
tk.Label(root, text="Username", fg="#cccccc", bg="#080808").pack(anchor="w", padx=40)
user_entry = tk.Entry(root, bg="#141414", fg="#ffffff", insertbackground="#ffffff", relief="flat")
user_entry.pack(fill="x", padx=40, pady=(2, 10), ipady=6)

tk.Label(root, text="Password", fg="#cccccc", bg="#080808").pack(anchor="w", padx=40)
pass_entry = tk.Entry(root, show="*", bg="#141414", fg="#ffffff", insertbackground="#ffffff", relief="flat")
pass_entry.pack(fill="x", padx=40, pady=(2, 10), ipady=6)

tk.Label(root, text="License Key (for Register / Key Login)", fg="#cccccc", bg="#080808").pack(anchor="w", padx=40)
key_entry = tk.Entry(root, bg="#141414", fg="#ffffff", insertbackground="#ffffff", relief="flat")
key_entry.pack(fill="x", padx=40, pady=(2, 16), ipady=6)

def do_login():
    try:
        res = drago.login(user_entry.get(), pass_entry.get())
        messagebox.showinfo("Authorized", f"Welcome {res['username']}\\nExpires: {res['expiresAt'] or 'Lifetime'}")
    except Exception as e:
        messagebox.showerror("Denied", str(e))

def do_license():
    try:
        res = drago.license_only(key_entry.get().strip())
        messagebox.showinfo("Authorized", f"License Active ({res['type']})\\nExpires: {res['expiresAt'] or 'Lifetime'}")
    except Exception as e:
        messagebox.showerror("Denied", str(e))

tk.Button(root, text="Sign In", command=do_login, bg="#E50924", fg="#ffffff", relief="flat", pady=8).pack(fill="x", padx=40, pady=4)
tk.Button(root, text="Activate License Key", command=do_license, bg="#26090D", fg="#ffffff", relief="flat", pady=8).pack(fill="x", padx=40, pady=4)

root.mainloop()
`,
          },
          website: {
            title: 'Python Website App (Flask Server + HTML)',
            fileName: 'website_example.py',
            description: 'Server-side Flask web portal keeping your App Secret secure on the server.',
            code: `from flask import Flask, render_template_string, request
from drago_auth import DragoAuthClient

app = Flask(__name__)

HTML = """
<!doctype html>
<html>
<body style="background:#080808;color:#fff;font-family:sans-serif;display:grid;place-items:center;min-height:100vh">
  <form method="post" style="background:#111;border:1px solid #26090D;padding:24px;border-radius:12px;width:340px">
    <h2 style="color:#FF233F;margin-top:0">${appName} Web Login</h2>
    <input name="username" placeholder="Username" style="width:100%;padding:10px;margin:6px 0;background:#080808;color:#fff;border:1px solid #333"/>
    <input name="password" type="password" placeholder="Password" style="width:100%;padding:10px;margin:6px 0;background:#080808;color:#fff;border:1px solid #333"/>
    <button style="width:100%;padding:10px;margin-top:10px;background:#E50924;color:#fff;border:0;border-radius:8px">Login</button>
    {% if msg %}<p style="margin-top:12px;color:#FF6B7D">{{ msg }}</p>{% endif %}
  </form>
</body>
</html>
"""

@app.route("/", methods=["GET", "POST"])
def index():
    msg = ""
    if request.method == "POST":
        client = DragoAuthClient(
            name="${appName}",
            app_id="${appId}",
            app_secret="${appSecret}",
            version="${version}",
            base_url="${apiBaseUrl}",
        )
        try:
            client.init()
            res = client.login(request.form.get("username", ""), request.form.get("password", ""), hwid="WEB-PORTAL")
            msg = f"Logged in as {res['username']} (Expires: {res['expiresAt'] or 'Lifetime'})"
        except Exception as exc:
            msg = f"Error: {exc}"
    return render_template_string(HTML, msg=msg)

if __name__ == "__main__":
    app.run(port=5000)
`,
          },
        },
        readme: `# ${appName} — Python DRAGO AUTH Examples\n\nCredentials pre-configured:\n- App Name: ${appName}\n- App ID: ${appId}\n- App Secret: ${appSecret}\n- API URL: ${apiBaseUrl}\n\n## Run Console\n\`python console_example.py\`\n\n## Run Desktop Form (GUI)\n\`python form_example.py\`\n\n## Run Website\n\`pip install -r requirements.txt && python website_example.py\`\n`,
      };
    }

    case 'csharp': {
      const sdkCode = `using System;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading.Tasks;

namespace DragoAuth
{
    public class DragoClient
    {
        private readonly HttpClient _http = new HttpClient();
        private readonly string _name;
        private readonly string _appId;
        private readonly string _appSecret;
        private readonly string _version;
        private readonly string _baseUrl;
        public string? SessionId { get; private set; }
        private string? _sessionKey;

        public DragoClient(string name, string appId, string appSecret, string version, string baseUrl)
        {
            _name = name;
            _appId = appId;
            _appSecret = appSecret;
            _version = version;
            _baseUrl = baseUrl.TrimEnd('/');
        }

        public static string GetHwid()
        {
            string raw = $"{Environment.MachineName}-{Environment.UserName}-{Environment.ProcessorCount}";
            byte[] hash = SHA256.HashData(Encoding.UTF8.GetBytes(raw));
            return Convert.ToHexString(hash).ToLowerInvariant()[..32];
        }

        private async Task<JsonElement> PostJsonAsync(string path, object body)
        {
            string json = JsonSerializer.Serialize(body);
            using var content = new StringContent(json, Encoding.UTF8, "application/json");
            using var resp = await _http.PostAsync($"{_baseUrl}{path}", content);
            string respText = await resp.Content.ReadAsStringAsync();
            using var doc = JsonDocument.Parse(respText);
            if (!resp.IsSuccessStatusCode)
            {
                string err = doc.RootElement.TryGetProperty("error", out var e) ? e.GetString() ?? respText : respText;
                throw new Exception(err);
            }
            return doc.RootElement.Clone();
        }

        private (long ts, string nonce, string sig) Sign(string payload)
        {
            if (string.IsNullOrEmpty(SessionId) || string.IsNullOrEmpty(_sessionKey))
                throw new InvalidOperationException("Call InitAsync() first.");
            long ts = DateTimeOffset.UtcNow.ToUnixTimeSeconds();
            string nonce = Convert.ToHexString(RandomNumberGenerator.GetBytes(12)).ToLowerInvariant();
            string msg = $"{ts}.{nonce}.{payload}";
            using var hmac = new HMACSHA256(Encoding.UTF8.GetBytes(_sessionKey));
            string sig = Convert.ToHexString(hmac.ComputeHash(Encoding.UTF8.GetBytes(msg))).ToLowerInvariant();
            return (ts, nonce, sig);
        }

        public async Task InitAsync()
        {
            var root = await PostJsonAsync("/init", new
            {
                appId = _appId,
                appSecret = _appSecret,
                name = _name,
                version = _version
            });
            var data = root.GetProperty("data");
            SessionId = data.GetProperty("sessionId").GetString();
            _sessionKey = data.GetProperty("sessionKey").GetString();
        }

        public async Task<JsonElement> LoginAsync(string username, string password, string? hwid = null)
        {
            string hw = hwid ?? GetHwid();
            var (ts, nonce, sig) = Sign($"{username}:{hw}");
            var root = await PostJsonAsync("/login", new
            {
                sessionId = SessionId,
                timestamp = ts,
                nonce,
                signature = sig,
                username,
                password,
                hwid = hw
            });
            return root.GetProperty("data").Clone();
        }

        public async Task<JsonElement> LicenseAsync(string licenseKey, string? hwid = null)
        {
            string hw = hwid ?? GetHwid();
            var (ts, nonce, sig) = Sign($"{licenseKey}:{hw}");
            var root = await PostJsonAsync("/license", new
            {
                sessionId = SessionId,
                timestamp = ts,
                nonce,
                signature = sig,
                key = licenseKey,
                hwid = hw
            });
            return root.GetProperty("data").Clone();
        }

        public async Task<JsonElement> RegisterAsync(string username, string password, string licenseKey, string? hwid = null)
        {
            string hw = hwid ?? GetHwid();
            var root = await PostJsonAsync("/register", new
            {
                sessionId = SessionId,
                username,
                password,
                licenseKey,
                hwid = hw
            });
            return root.GetProperty("data").Clone();
        }
    }
}
`;

      return {
        id: 'csharp',
        label: 'C#',
        shortExt: '.cs',
        zipFileName: 'drago-auth-csharp-example.zip',
        sdkFileName: 'DragoAuth.cs',
        sdkCode,
        configFileName: 'DragoAuthExample.csproj',
        configCode: `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net8.0</TargetFramework>
    <ImplicitUsings>enable</ImplicitUsings>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
`,
        examples: {
          console: {
            title: 'C# Console App (.NET 8)',
            fileName: 'Program.cs',
            description: 'Ready-to-run .NET Console integration using DragoAuth.cs.',
            code: `using System;
using DragoAuth;

var drago = new DragoClient(
    name: "${appName}",
    appId: "${appId}",
    appSecret: "${appSecret}",
    version: "${version}",
    baseUrl: "${apiBaseUrl}"
);

Console.WriteLine("Connecting to DRAGO AUTH...");
await drago.InitAsync();
Console.WriteLine("Connected! Session: " + drago.SessionId);

Console.WriteLine("[1] Login  [2] Register  [3] License Only");
string? choice = Console.ReadLine();

try
{
    if (choice == "1")
    {
        Console.Write("Username: ");
        string user = Console.ReadLine() ?? "";
        Console.Write("Password: ");
        string pass = Console.ReadLine() ?? "";
        var res = await drago.LoginAsync(user, pass);
        Console.WriteLine("Authorized! Expires: " + res.GetProperty("expiresAt"));
    }
    else if (choice == "2")
    {
        Console.Write("Username: ");
        string user = Console.ReadLine() ?? "";
        Console.Write("Password: ");
        string pass = Console.ReadLine() ?? "";
        Console.Write("License Key: ");
        string key = Console.ReadLine() ?? "";
        var res = await drago.RegisterAsync(user, pass, key);
        Console.WriteLine("Registered! User: " + res.GetProperty("username"));
    }
    else if (choice == "3")
    {
        Console.Write("License Key: ");
        string key = Console.ReadLine() ?? "";
        var res = await drago.LicenseAsync(key);
        Console.WriteLine("License Valid! Type: " + res.GetProperty("type"));
    }
}
catch (Exception ex)
{
    Console.WriteLine("Auth Error: " + ex.Message);
}
`,
          },
          form: {
            title: 'C# WinForms Desktop App (.NET 8 Windows)',
            fileName: 'LoginForm.cs',
            description: 'Complete Windows Forms GUI class ready for Visual Studio.',
            code: `using System;
using System.Drawing;
using System.Windows.Forms;
using DragoAuth;

namespace DragoWinFormsApp
{
    public class LoginForm : Form
    {
        private readonly DragoClient _drago = new DragoClient(
            name: "${appName}",
            appId: "${appId}",
            appSecret: "${appSecret}",
            version: "${version}",
            baseUrl: "${apiBaseUrl}"
        );

        private readonly TextBox _txtUser = new TextBox { Left = 32, Top = 60, Width = 280, PlaceholderText = "Username" };
        private readonly TextBox _txtPass = new TextBox { Left = 32, Top = 100, Width = 280, UseSystemPasswordChar = true, PlaceholderText = "Password" };
        private readonly TextBox _txtKey = new TextBox { Left = 32, Top = 140, Width = 280, PlaceholderText = "License Key (Optional)" };
        private readonly Button _btnLogin = new Button { Left = 32, Top = 185, Width = 135, Height = 36, Text = "Sign In", BackColor = Color.FromArgb(229, 9, 36), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };
        private readonly Button _btnLicense = new Button { Left = 177, Top = 185, Width = 135, Height = 36, Text = "Activate Key", BackColor = Color.FromArgb(38, 9, 13), ForeColor = Color.White, FlatStyle = FlatStyle.Flat };

        public LoginForm()
        {
            Text = "${appName} — DRAGO AUTH";
            BackColor = Color.FromArgb(8, 8, 8);
            ForeColor = Color.White;
            Width = 360;
            Height = 290;
            Controls.AddRange(new Control[] { _txtUser, _txtPass, _txtKey, _btnLogin, _btnLicense });

            Load += async (_, _) => await _drago.InitAsync();
            _btnLogin.Click += async (_, _) =>
            {
                try
                {
                    var res = await _drago.LoginAsync(_txtUser.Text, _txtPass.Text);
                    MessageBox.Show($"Welcome {res.GetProperty("username")}");
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "Denied"); }
            };
            _btnLicense.Click += async (_, _) =>
            {
                try
                {
                    var res = await _drago.LicenseAsync(_txtKey.Text.Trim());
                    MessageBox.Show($"License active ({res.GetProperty("type")})");
                }
                catch (Exception ex) { MessageBox.Show(ex.Message, "Denied"); }
            };
        }
    }
}
`,
          },
          website: {
            title: 'C# ASP.NET Core Website Backend',
            fileName: 'WebProgram.cs',
            description: 'Minimal ASP.NET Core web server keeping App Secret on the backend.',
            code: `using DragoAuth;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();

app.MapGet("/", () => Results.Content(@"
<!doctype html><html><body style='background:#080808;color:#fff;font-family:sans-serif;padding:40px'>
  <form method='post' action='/login' style='max-width:340px;margin:auto;background:#111;padding:24px;border-radius:12px'>
    <h2 style='color:#FF233F'>${appName} Portal</h2>
    <input name='username' placeholder='Username' style='width:100%;padding:10px;margin:6px 0'/><br/>
    <input name='password' type='password' placeholder='Password' style='width:100%;padding:10px;margin:6px 0'/><br/>
    <button style='width:100%;padding:10px;background:#E50924;color:#fff;border:0'>Login</button>
  </form>
</body></html>", "text/html"));

app.MapPost("/login", async (HttpRequest req) =>
{
    var form = await req.ReadFormAsync();
    var drago = new DragoClient("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}");
    await drago.InitAsync();
    try
    {
        var res = await drago.LoginAsync(form["username"]!, form["password"]!, "ASPNET-WEB");
        return Results.Ok(res);
    }
    catch (Exception ex)
    {
        return Results.Unauthorized();
    }
});

app.Run();
`,
          },
        },
        readme: `# ${appName} — C# (.NET 8) DRAGO AUTH Examples\n\n- App Name: ${appName}\n- App ID: ${appId}\n- App Secret: ${appSecret}\n- API URL: ${apiBaseUrl}\n\n## Console\nCopy \`DragoAuth.cs\` + \`Program.cs\` + \`DragoAuthExample.csproj\` and run \`dotnet run\`.\n`,
      };
    }

    case 'cpp': {
      const sdkCode = `#pragma once
// Requires libcurl + OpenSSL (-lcurl -lcrypto) or WinHTTP + BCrypt on Windows.
#include <curl/curl.h>
#include <openssl/hmac.h>
#include <openssl/rand.h>
#include <chrono>
#include <iomanip>
#include <sstream>
#include <stdexcept>
#include <string>

namespace drago {

inline size_t write_cb(void* contents, size_t size, size_t nmemb, std::string* s) {
    s->append(static_cast<char*>(contents), size * nmemb);
    return size * nmemb;
}

inline std::string hmac_sha256_hex(const std::string& key, const std::string& data) {
    unsigned char hash[EVP_MAX_MD_SIZE];
    unsigned int len = 0;
    HMAC(EVP_sha256(), key.data(), static_cast<int>(key.size()),
         reinterpret_cast<const unsigned char*>(data.data()), data.size(), hash, &len);
    std::ostringstream oss;
    for (unsigned int i = 0; i < len; ++i)
        oss << std::hex << std::setw(2) << std::setfill('0') << static_cast<int>(hash[i]);
    return oss.str();
}

inline std::string random_hex(size_t bytes = 12) {
    unsigned char buf[32];
    RAND_bytes(buf, static_cast<int>(bytes));
    std::ostringstream oss;
    for (size_t i = 0; i < bytes; ++i)
        oss << std::hex << std::setw(2) << std::setfill('0') << static_cast<int>(buf[i]);
    return oss.str();
}

inline std::string json_get(const std::string& json, const std::string& key) {
    std::string needle = "\\"" + key + "\\":\\"";
    auto pos = json.find(needle);
    if (pos == std::string::npos) return "";
    pos += needle.size();
    auto end = json.find('"', pos);
    return end == std::string::npos ? "" : json.substr(pos, end - pos);
}

class Client {
public:
    std::string name, app_id, app_secret, version, base_url, session_id, session_key;

    Client(std::string n, std::string id, std::string sec, std::string ver, std::string url)
        : name(std::move(n)), app_id(std::move(id)), app_secret(std::move(sec)),
          version(std::move(ver)), base_url(std::move(url)) {}

    std::string post(const std::string& path, const std::string& body) {
        CURL* curl = curl_easy_init();
        if (!curl) throw std::runtime_error("CURL init failed");
        std::string response;
        struct curl_slist* headers = nullptr;
        headers = curl_slist_append(headers, "Content-Type: application/json");
        std::string url = base_url + path;
        curl_easy_setopt(curl, CURLOPT_URL, url.c_str());
        curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
        curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body.c_str());
        curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, write_cb);
        curl_easy_setopt(curl, CURLOPT_WRITEDATA, &response);
        CURLcode res = curl_easy_perform(curl);
        curl_slist_free_all(headers);
        curl_easy_cleanup(curl);
        if (res != CURLE_OK) throw std::runtime_error(curl_easy_strerror(res));
        return response;
    }

    void init() {
        std::string body = "{\\"appId\\":\\"" + app_id + "\\",\\"appSecret\\":\\"" + app_secret +
                           "\\",\\"name\\":\\"" + name + "\\",\\"version\\":\\"" + version + "\\"}";
        std::string res = post("/init", body);
        session_id = json_get(res, "sessionId");
        session_key = json_get(res, "sessionKey");
        if (session_id.empty()) throw std::runtime_error("Init failed: " + res);
    }

    std::string login(const std::string& user, const std::string& pass, const std::string& hwid = "CPP-HWID-01") {
        auto ts = std::chrono::duration_cast<std::chrono::seconds>(
                      std::chrono::system_clock::now().time_since_epoch()).count();
        std::string nonce = random_hex(12);
        std::string sig = hmac_sha256_hex(session_key, std::to_string(ts) + "." + nonce + "." + user + ":" + hwid);
        std::string body = "{\\"sessionId\\":\\"" + session_id + "\\",\\"timestamp\\":" + std::to_string(ts) +
                           ",\\"nonce\\":\\"" + nonce + "\\",\\"signature\\":\\"" + sig +
                           "\\",\\"username\\":\\"" + user + "\\",\\"password\\":\\"" + pass +
                           "\\",\\"hwid\\":\\"" + hwid + "\\"}";
        return post("/login", body);
    }

    std::string verify_license(const std::string& key, const std::string& hwid = "CPP-HWID-01") {
        auto ts = std::chrono::duration_cast<std::chrono::seconds>(
                      std::chrono::system_clock::now().time_since_epoch()).count();
        std::string nonce = random_hex(12);
        std::string sig = hmac_sha256_hex(session_key, std::to_string(ts) + "." + nonce + "." + key + ":" + hwid);
        std::string body = "{\\"sessionId\\":\\"" + session_id + "\\",\\"timestamp\\":" + std::to_string(ts) +
                           ",\\"nonce\\":\\"" + nonce + "\\",\\"signature\\":\\"" + sig +
                           "\\",\\"key\\":\\"" + key + "\\",\\"hwid\\":\\"" + hwid + "\\"}";
        return post("/license", body);
    }
};

} // namespace drago
`;

      return {
        id: 'cpp',
        label: 'C++',
        shortExt: '.cpp',
        zipFileName: 'drago-auth-cpp-example.zip',
        sdkFileName: 'drago_auth.hpp',
        sdkCode,
        configFileName: 'CMakeLists.txt',
        configCode: `cmake_minimum_required(VERSION 3.16)
project(DragoAuthCppExample CXX)
set(CMAKE_CXX_STANDARD 20)
find_package(CURL REQUIRED)
find_package(OpenSSL REQUIRED)
add_executable(drago_console console_example.cpp)
target_link_libraries(drago_console PRIVATE CURL::libcurl OpenSSL::Crypto)
`,
        examples: {
          console: {
            title: 'C++20 Console App',
            fileName: 'console_example.cpp',
            description: 'C++ CLI login & license verification using drago_auth.hpp.',
            code: `#include <iostream>
#include "drago_auth.hpp"

int main() {
    drago::Client client(
        "${appName}",
        "${appId}",
        "${appSecret}",
        "${version}",
        "${apiBaseUrl}"
    );

    try {
        std::cout << "Connecting to DRAGO AUTH...\\n";
        client.init();
        std::cout << "Session active: " << client.session_id << "\\n";

        std::string username, password;
        std::cout << "Username: ";
        std::getline(std::cin, username);
        std::cout << "Password: ";
        std::getline(std::cin, password);

        std::string res = client.login(username, password);
        std::cout << "Server Response: " << res << "\\n";
    } catch (const std::exception& ex) {
        std::cerr << "Error: " << ex.what() << "\\n";
        return 1;
    }
    return 0;
}
`,
          },
          form: {
            title: 'C++ Win32 Desktop GUI Form',
            fileName: 'form_win32_example.cpp',
            description: 'Native Windows GUI login window (Win32 API + drago_auth.hpp).',
            code: `#include <windows.h>
#include "drago_auth.hpp"

drago::Client g_client("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}");
HWND hUser, hPass;

LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    if (msg == WM_CREATE) {
        CreateWindowA("STATIC", "${appName} Login", WS_VISIBLE | WS_CHILD, 24, 16, 280, 22, hwnd, nullptr, nullptr, nullptr);
        hUser = CreateWindowA("EDIT", "", WS_VISIBLE | WS_CHILD | WS_BORDER, 24, 48, 280, 26, hwnd, nullptr, nullptr, nullptr);
        hPass = CreateWindowA("EDIT", "", WS_VISIBLE | WS_CHILD | WS_BORDER | ES_PASSWORD, 24, 84, 280, 26, hwnd, nullptr, nullptr, nullptr);
        CreateWindowA("BUTTON", "Sign In", WS_VISIBLE | WS_CHILD, 24, 124, 280, 32, hwnd, (HMENU)1, nullptr, nullptr);
        g_client.init();
    } else if (msg == WM_COMMAND && LOWORD(wp) == 1) {
        char u[256]{}, p[256]{};
        GetWindowTextA(hUser, u, 255);
        GetWindowTextA(hPass, p, 255);
        try {
            std::string res = g_client.login(u, p);
            MessageBoxA(hwnd, res.c_str(), "DRAGO AUTH", MB_OK);
        } catch (const std::exception& e) {
            MessageBoxA(hwnd, e.what(), "Auth Error", MB_ICONERROR);
        }
    } else if (msg == WM_DESTROY) {
        PostQuitMessage(0);
    }
    return DefWindowProcA(hwnd, msg, wp, lp);
}

int WINAPI WinMain(HINSTANCE hInst, HINSTANCE, LPSTR, int nShow) {
    WNDCLASSA wc{0, WndProc, 0, 0, hInst, nullptr, nullptr, (HBRUSH)(COLOR_WINDOW + 1), nullptr, "DragoWin32"};
    RegisterClassA(&wc);
    HWND hwnd = CreateWindowA("DragoWin32", "${appName}", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 200, 200, 350, 220, nullptr, nullptr, hInst, nullptr);
    MSG m;
    while (GetMessageA(&m, nullptr, 0, 0)) { TranslateMessage(&m); DispatchMessageA(&m); }
    return 0;
}
`,
          },
          website: {
            title: 'C++ Web Backend (cpp-httplib)',
            fileName: 'website_example.cpp',
            description: 'C++ HTTP server handling browser login forms securely via drago_auth.hpp.',
            code: `#include "httplib.h"
#include "drago_auth.hpp"

int main() {
    httplib::Server svr;

    svr.Get("/", [](const httplib::Request&, httplib::Response& res) {
        res.set_content(
            "<body style='background:#080808;color:#fff;font-family:sans-serif;padding:40px'>"
            "<form method='post' action='/login'>"
            "<h2>${appName} C++ Web Auth</h2>"
            "<input name='username' placeholder='Username'/><br/><br/>"
            "<input name='password' type='password' placeholder='Password'/><br/><br/>"
            "<button style='background:#E50924;color:#fff;padding:10px 20px;border:0'>Login</button>"
            "</form></body>",
            "text/html"
        );
    });

    svr.Post("/login", [](const httplib::Request& req, httplib::Response& res) {
        drago::Client client("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}");
        client.init();
        std::string user = req.get_param_value("username");
        std::string pass = req.get_param_value("password");
        res.set_content(client.login(user, pass, "CPP-WEB"), "application/json");
    });

    svr.listen("0.0.0.0", 8080);
}
`,
          },
        },
        readme: `# ${appName} — C++20 DRAGO AUTH Examples\n\n- App Name: ${appName}\n- App ID: ${appId}\n- App Secret: ${appSecret}\n- API URL: ${apiBaseUrl}\n\nBuild Console:\n\`g++ -std=c++20 console_example.cpp -lcurl -lcrypto -o drago_console\`\n`,
      };
    }

    case 'java': {
      const sdkCode = `import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class DragoAuth {
    private final HttpClient http = HttpClient.newHttpClient();
    private final String name, appId, appSecret, version, baseUrl;
    public String sessionId;
    private String sessionKey;

    public DragoAuth(String name, String appId, String appSecret, String version, String baseUrl) {
        this.name = name;
        this.appId = appId;
        this.appSecret = appSecret;
        this.version = version;
        this.baseUrl = baseUrl.replaceAll("/+$", "");
    }

    private static String extractJson(String json, String key) {
        Matcher m = Pattern.compile("\\"" + key + "\\"\\\\s*:\\\\s*\\"([^\\"]*)\\"").matcher(json);
        return m.find() ? m.group(1) : "";
    }

    private static String hmacSha256(String secret, String message) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] raw = mac.doFinal(message.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : raw) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private static String randomNonce() {
        byte[] bytes = new byte[12];
        new SecureRandom().nextBytes(bytes);
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private String post(String path, String jsonBody) throws Exception {
        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(baseUrl + path))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                .build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
        if (res.statusCode() >= 400) {
            throw new RuntimeException(res.body());
        }
        return res.body();
    }

    public void init() throws Exception {
        String body = String.format(
            "{\\"appId\\":\\"%s\\",\\"appSecret\\":\\"%s\\",\\"name\\":\\"%s\\",\\"version\\":\\"%s\\"}",
            appId, appSecret, name, version
        );
        String res = post("/init", body);
        this.sessionId = extractJson(res, "sessionId");
        this.sessionKey = extractJson(res, "sessionKey");
    }

    public String login(String username, String password, String hwid) throws Exception {
        long ts = Instant.now().getEpochSecond();
        String nonce = randomNonce();
        String sig = hmacSha256(sessionKey, ts + "." + nonce + "." + username + ":" + hwid);
        String body = String.format(
            "{\\"sessionId\\":\\"%s\\",\\"timestamp\\":%d,\\"nonce\\":\\"%s\\",\\"signature\\":\\"%s\\",\\"username\\":\\"%s\\",\\"password\\":\\"%s\\",\\"hwid\\":\\"%s\\"}",
            sessionId, ts, nonce, sig, username, password, hwid
        );
        return post("/login", body);
    }

    public String verifyLicense(String licenseKey, String hwid) throws Exception {
        long ts = Instant.now().getEpochSecond();
        String nonce = randomNonce();
        String sig = hmacSha256(sessionKey, ts + "." + nonce + "." + licenseKey + ":" + hwid);
        String body = String.format(
            "{\\"sessionId\\":\\"%s\\",\\"timestamp\\":%d,\\"nonce\\":\\"%s\\",\\"signature\\":\\"%s\\",\\"key\\":\\"%s\\",\\"hwid\\":\\"%s\\"}",
            sessionId, ts, nonce, sig, licenseKey, hwid
        );
        return post("/license", body);
    }
}
`;

      return {
        id: 'java',
        label: 'Java',
        shortExt: '.java',
        zipFileName: 'drago-auth-java-example.zip',
        sdkFileName: 'DragoAuth.java',
        sdkCode,
        configFileName: 'pom.xml',
        configCode: `<project xmlns="http://maven.apache.org/POM/4.0.0">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.dragoauth</groupId>
  <artifactId>drago-example</artifactId>
  <version>1.0.0</version>
  <properties>
    <maven.compiler.source>17</maven.compiler.source>
    <maven.compiler.target>17</maven.compiler.target>
  </properties>
</project>
`,
        examples: {
          console: {
            title: 'Java 17+ Console App',
            fileName: 'ConsoleExample.java',
            description: 'Standard JDK 17 HttpClient console application (zero external jars).',
            code: `import java.util.Scanner;

public class ConsoleExample {
    public static void main(String[] args) throws Exception {
        DragoAuth drago = new DragoAuth(
            "${appName}",
            "${appId}",
            "${appSecret}",
            "${version}",
            "${apiBaseUrl}"
        );

        drago.init();
        System.out.println("Connected! Session: " + drago.sessionId);

        Scanner sc = new Scanner(System.in);
        System.out.print("Username: ");
        String user = sc.nextLine();
        System.out.print("Password: ");
        String pass = sc.nextLine();

        String result = drago.login(user, pass, "JAVA-HWID-01");
        System.out.println("Authorized: " + result);
    }
}
`,
          },
          form: {
            title: 'Java Swing Desktop Form (GUI)',
            fileName: 'FormExample.java',
            description: 'Dark desktop login frame built with built-in Java Swing.',
            code: `import javax.swing.*;
import java.awt.*;

public class FormExample {
    public static void main(String[] args) throws Exception {
        DragoAuth drago = new DragoAuth(
            "${appName}",
            "${appId}",
            "${appSecret}",
            "${version}",
            "${apiBaseUrl}"
        );
        drago.init();

        JFrame frame = new JFrame("${appName} — DRAGO AUTH");
        frame.setSize(380, 260);
        frame.setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        frame.getContentPane().setBackground(new Color(8, 8, 8));
        frame.setLayout(new GridLayout(5, 1, 10, 10));

        JTextField userField = new JTextField();
        JPasswordField passField = new JPasswordField();
        JButton loginBtn = new JButton("Sign In");
        loginBtn.setBackground(new Color(229, 9, 36));
        loginBtn.setForeground(Color.WHITE);

        JLabel title = new JLabel("${appName} Login", SwingConstants.CENTER);
        title.setForeground(new Color(255, 35, 63));
        frame.add(title);
        frame.add(userField);
        frame.add(passField);
        frame.add(loginBtn);

        loginBtn.addActionListener(e -> {
            try {
                String res = drago.login(userField.getText(), new String(passField.getPassword()), "JAVA-GUI-01");
                JOptionPane.showMessageDialog(frame, "Authorized!\\n" + res);
            } catch (Exception ex) {
                JOptionPane.showMessageDialog(frame, ex.getMessage(), "Denied", JOptionPane.ERROR_MESSAGE);
            }
        });

        frame.setVisible(true);
    }
}
`,
          },
          website: {
            title: 'Java Built-in Web Server',
            fileName: 'WebsiteExample.java',
            description: 'Self-contained JDK HttpServer web login handler.',
            code: `import com.sun.net.httpserver.HttpServer;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;

public class WebsiteExample {
    public static void main(String[] args) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);
        server.createContext("/", ex -> {
            if ("POST".equalsIgnoreCase(ex.getRequestMethod())) {
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                String[] parts = body.split("&");
                String u = URLDecoder.decode(parts[0].split("=")[1], StandardCharsets.UTF_8);
                String p = URLDecoder.decode(parts[1].split("=")[1], StandardCharsets.UTF_8);
                try {
                    DragoAuth drago = new DragoAuth("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}");
                    drago.init();
                    byte[] out = drago.login(u, p, "JAVA-WEB").getBytes(StandardCharsets.UTF_8);
                    ex.sendResponseHeaders(200, out.length);
                    try (OutputStream os = ex.getResponseBody()) { os.write(out); }
                } catch (Exception err) {
                    byte[] out = err.getMessage().getBytes(StandardCharsets.UTF_8);
                    ex.sendResponseHeaders(401, out.length);
                    try (OutputStream os = ex.getResponseBody()) { os.write(out); }
                }
                return;
            }
            byte[] html = ("<body style='background:#080808;color:#fff;font-family:sans-serif;padding:40px'>"
                + "<form method='post'><h2>${appName} Java Web</h2>"
                + "<input name='u' placeholder='Username'/><br/><br/>"
                + "<input name='p' type='password' placeholder='Password'/><br/><br/>"
                + "<button style='background:#E50924;color:#fff;padding:10px 20px;border:0'>Login</button></form></body>").getBytes();
            ex.sendResponseHeaders(200, html.length);
            try (OutputStream os = ex.getResponseBody()) { os.write(html); }
        });
        server.start();
        System.out.println("Java Web Portal running on http://localhost:8080");
    }
}
`,
          },
        },
        readme: `# ${appName} — Java 17+ DRAGO AUTH Examples\n\nCompile & run:\n\`javac DragoAuth.java ConsoleExample.java && java ConsoleExample\`\n`,
      };
    }

    case 'javascript': {
      const sdkCode = `import crypto from 'node:crypto';

export class DragoClient {
  constructor({ name, appId, appSecret, version, baseUrl }) {
    this.name = name;
    this.appId = appId;
    this.appSecret = appSecret;
    this.version = version;
    this.baseUrl = baseUrl.replace(/\\/+$/, '');
    this.sessionId = null;
    this.sessionKey = null;
  }

  async post(path, body) {
    const res = await fetch(\`\${this.baseUrl}\${path}\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'DRAGO AUTH request failed');
    return data;
  }

  sign(payload) {
    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = crypto.randomBytes(12).toString('hex');
    const signature = crypto
      .createHmac('sha256', this.sessionKey)
      .update(\`\${timestamp}.\${nonce}.\${payload}\`)
      .digest('hex');
    return { timestamp, nonce, signature };
  }

  async init() {
    const res = await this.post('/init', {
      appId: this.appId,
      appSecret: this.appSecret,
      name: this.name,
      version: this.version,
    });
    this.sessionId = res.data.sessionId;
    this.sessionKey = res.data.sessionKey;
    return res.data;
  }

  async login(username, password, hwid = 'NODE-HWID-01') {
    const { timestamp, nonce, signature } = this.sign(\`\${username}:\${hwid}\`);
    return (await this.post('/login', {
      sessionId: this.sessionId,
      timestamp,
      nonce,
      signature,
      username,
      password,
      hwid,
    })).data;
  }

  async verifyLicense(key, hwid = 'NODE-HWID-01') {
    const { timestamp, nonce, signature } = this.sign(\`\${key}:\${hwid}\`);
    return (await this.post('/license', {
      sessionId: this.sessionId,
      timestamp,
      nonce,
      signature,
      key,
      hwid,
    })).data;
  }
}
`;

      return {
        id: 'javascript',
        label: 'JavaScript / TS',
        shortExt: '.js',
        zipFileName: 'drago-auth-javascript-example.zip',
        sdkFileName: 'dragoAuth.js',
        sdkCode,
        configFileName: 'package.json',
        configCode: `{
  "name": "drago-auth-js-example",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "console": "node console_example.js"
  }
}
`,
        examples: {
          console: {
            title: 'Node.js Console App',
            fileName: 'console_example.js',
            description: 'Node 20+ CLI app using built-in fetch & node:crypto.',
            code: `import readline from 'node:readline/promises';
import { DragoClient } from './dragoAuth.js';

const drago = new DragoClient({
  name: '${appName}',
  appId: '${appId}',
  appSecret: '${appSecret}',
  version: '${version}',
  baseUrl: '${apiBaseUrl}',
});

await drago.init();
console.log('Connected! Session:', drago.sessionId);

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const username = await rl.question('Username: ');
const password = await rl.question('Password: ');
rl.close();

const auth = await drago.login(username, password);
console.log('Authorized:', auth);
`,
          },
          form: {
            title: 'Desktop / Electron HTML Form',
            fileName: 'form_example.html',
            description: 'Standalone Desktop WebView / Electron form with WebCrypto HMAC signing.',
            code: `<!doctype html>
<html>
<body style="background:#080808;color:#fff;font-family:system-ui;display:grid;place-items:center;min-height:100vh">
  <div style="width:360px;background:#111;border:1px solid #26090D;padding:24px;border-radius:12px">
    <h2 style="color:#FF233F;margin-top:0">${appName} Desktop Form</h2>
    <input id="user" placeholder="Username" style="width:100%;padding:10px;margin:6px 0;background:#080808;color:#fff;border:1px solid #333"/>
    <input id="pass" type="password" placeholder="Password" style="width:100%;padding:10px;margin:6px 0;background:#080808;color:#fff;border:1px solid #333"/>
    <button onclick="signIn()" style="width:100%;padding:10px;margin-top:10px;background:#E50924;color:#fff;border:0;border-radius:8px">Sign In</button>
    <pre id="out" style="margin-top:12px;font-size:12px;color:#ccc"></pre>
  </div>
  <script>
    const BASE = '${apiBaseUrl}';
    async function hmacHex(secret, msg) {
      const enc = new TextEncoder();
      const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
      return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
    }
    async function signIn() {
      const init = await (await fetch(BASE + '/init', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ appId: '${appId}', name: '${appName}', version: '${version}' })
      })).json();
      const ts = Math.floor(Date.now() / 1000);
      const nonce = crypto.randomUUID().replace(/-/g, '');
      const u = document.getElementById('user').value;
      const p = document.getElementById('pass').value;
      const sig = await hmacHex(init.data.sessionKey, ts + '.' + nonce + '.' + u + ':DESKTOP-FORM');
      const res = await (await fetch(BASE + '/login', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({ sessionId: init.data.sessionId, timestamp: ts, nonce, signature: sig, username: u, password: p, hwid: 'DESKTOP-FORM' })
      })).json();
      document.getElementById('out').textContent = JSON.stringify(res, null, 2);
    }
  </script>
</body>
</html>
`,
          },
          website: {
            title: 'Website React / Browser Integration',
            fileName: 'website_example.tsx',
            description: 'Drop-in React component for Website authentication against DRAGO AUTH.',
            code: `import React, { useState } from 'react';

const API_BASE = '${apiBaseUrl}';
const APP_ID = '${appId}';

async function hmacSha256(key: string, msg: string) {
  const enc = new TextEncoder();
  const cryptoKey = await crypto.subtle.importKey(
    'raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function DragoWebsiteLogin() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const initRes = await fetch(\`\${API_BASE}/init\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appId: APP_ID }),
    });
    const initJson = await initRes.json();
    const { sessionId, sessionKey } = initJson.data;

    const timestamp = Math.floor(Date.now() / 1000);
    const nonce = crypto.randomUUID().replace(/-/g, '');
    const signature = await hmacSha256(sessionKey, \`\${timestamp}.\${nonce}.\${username}:WEB-CLIENT\`);

    const loginRes = await fetch(\`\${API_BASE}/login\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, timestamp, nonce, signature, username, password, hwid: 'WEB-CLIENT' }),
    });
    const data = await loginRes.json();
    setStatus(loginRes.ok ? \`Authorized: \${data.data.username}\` : data.error);
  }

  return (
    <form onSubmit={handleLogin}>
      <h3>${appName} Website Auth</h3>
      <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Username" />
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password" />
      <button type="submit">Sign In</button>
      {status && <p>{status}</p>}
    </form>
  );
}
`,
          },
        },
        readme: `# ${appName} — JavaScript / TypeScript DRAGO AUTH Examples\n\nRun Console:\n\`node console_example.js\`\n`,
      };
    }

    case 'php': {
      const sdkCode = `<?php

class DragoAuth {
    private string $name;
    private string $appId;
    private string $appSecret;
    private string $version;
    private string $baseUrl;
    public ?string $sessionId = null;
    private ?string $sessionKey = null;

    public function __construct(string $name, string $appId, string $appSecret, string $version, string $baseUrl) {
        $this->name = $name;
        $this->appId = $appId;
        $this->appSecret = $appSecret;
        $this->version = $version;
        $this->baseUrl = rtrim($baseUrl, '/');
    }

    private function post(string $path, array $payload): array {
        $ch = curl_init($this->baseUrl . $path);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_POST => true,
            CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
            CURLOPT_POSTFIELDS => json_encode($payload),
        ]);
        $raw = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $data = json_decode($raw ?: '{}', true);
        if ($code >= 400) {
            throw new RuntimeException($data['error'] ?? 'Request failed');
        }
        return $data;
    }

    public function init(): void {
        $res = $this->post('/init', [
            'appId' => $this->appId,
            'appSecret' => $this->appSecret,
            'name' => $this->name,
            'version' => $this->version,
        ]);
        $this->sessionId = $res['data']['sessionId'];
        $this->sessionKey = $res['data']['sessionKey'];
    }

    public function login(string $username, string $password, string $hwid = 'PHP-HWID-01'): array {
        $ts = time();
        $nonce = bin2hex(random_bytes(12));
        $sig = hash_hmac('sha256', "$ts.$nonce.$username:$hwid", $this->sessionKey);
        return $this->post('/login', [
            'sessionId' => $this->sessionId,
            'timestamp' => $ts,
            'nonce' => $nonce,
            'signature' => $sig,
            'username' => $username,
            'password' => $password,
            'hwid' => $hwid,
        ])['data'];
    }

    public function verifyLicense(string $key, string $hwid = 'PHP-HWID-01'): array {
        $ts = time();
        $nonce = bin2hex(random_bytes(12));
        $sig = hash_hmac('sha256', "$ts.$nonce.$key:$hwid", $this->sessionKey);
        return $this->post('/license', [
            'sessionId' => $this->sessionId,
            'timestamp' => $ts,
            'nonce' => $nonce,
            'signature' => $sig,
            'key' => $key,
            'hwid' => $hwid,
        ])['data'];
    }
}
`;

      return {
        id: 'php',
        label: 'PHP',
        shortExt: '.php',
        zipFileName: 'drago-auth-php-example.zip',
        sdkFileName: 'DragoAuth.php',
        sdkCode,
        configFileName: 'composer.json',
        configCode: `{\n  "name": "drago-auth/php-example",\n  "require": { "php": ">=8.1", "ext-curl": "*" }\n}\n`,
        examples: {
          console: {
            title: 'PHP 8 CLI Console App',
            fileName: 'console_example.php',
            description: 'Command-line PHP login script.',
            code: `<?php
require_once __DIR__ . '/DragoAuth.php';

$drago = new DragoAuth("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}");
$drago->init();
echo "Session: {$drago->sessionId}\\n";

$username = readline("Username: ");
$password = readline("Password: ");

try {
    $res = $drago->login($username, $password);
    echo "Authorized: " . json_encode($res) . "\\n";
} catch (Throwable $e) {
    echo "Error: " . $e->getMessage() . "\\n";
}
`,
          },
          form: {
            title: 'PHP Local Form App',
            fileName: 'form_example.php',
            description: 'Self-hosted desktop/local PHP form using built-in PHP server.',
            code: `<?php
require_once __DIR__ . '/DragoAuth.php';
$message = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $drago = new DragoAuth("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}");
    try {
        $drago->init();
        $res = $drago->verifyLicense($_POST['license'] ?? '');
        $message = 'License Active: ' . ($res['expiresAt'] ?? 'Lifetime');
    } catch (Throwable $e) {
        $message = 'Error: ' . $e->getMessage();
    }
}
?>
<!doctype html><html><body style="background:#080808;color:#fff;font-family:sans-serif;padding:40px">
<form method="post" style="max-width:340px;margin:auto;background:#111;padding:24px;border-radius:12px">
  <h2 style="color:#FF233F">${appName} License Form</h2>
  <input name="license" placeholder="DRAGO-XXXXX-..." style="width:100%;padding:10px;margin:8px 0"/>
  <button style="width:100%;padding:10px;background:#E50924;color:#fff;border:0">Activate</button>
  <?php if ($message) echo "<p>$message</p>"; ?>
</form></body></html>
`,
          },
          website: {
            title: 'PHP Website Authentication Portal',
            fileName: 'index.php',
            description: 'Production PHP web portal keeping App Secret private on the server.',
            code: `<?php
require_once __DIR__ . '/DragoAuth.php';
session_start();
$msg = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $drago = new DragoAuth("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}");
    try {
        $drago->init();
        $res = $drago->login($_POST['username'] ?? '', $_POST['password'] ?? '', 'PHP-WEBSITE');
        $_SESSION['drago_user'] = $res['username'];
        $msg = "Welcome {$res['username']}!";
    } catch (Throwable $e) {
        $msg = "Denied: " . $e->getMessage();
    }
}
?>
<!doctype html><html><body style="background:#080808;color:#fff;font-family:sans-serif;padding:40px">
<form method="post" style="max-width:340px;margin:auto;background:#111;padding:24px;border-radius:12px">
  <h2 style="color:#FF233F">${appName} Website</h2>
  <input name="username" placeholder="Username" style="width:100%;padding:10px;margin:6px 0"/>
  <input name="password" type="password" placeholder="Password" style="width:100%;padding:10px;margin:6px 0"/>
  <button style="width:100%;padding:10px;background:#E50924;color:#fff;border:0">Sign In</button>
  <?php if ($msg) echo "<p>$msg</p>"; ?>
</form></body></html>
`,
          },
        },
        readme: `# ${appName} — PHP 8+ DRAGO AUTH Examples\n\nCLI:\n\`php console_example.php\`\n\nWebsite:\n\`php -S localhost:8080 index.php\`\n`,
      };
    }

    case 'go': {
      const sdkCode = `package dragoauth

import (
	"bytes"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

type Client struct {
	Name, AppID, AppSecret, Version, BaseURL string
	SessionID, SessionKey                    string
}

func New(name, appID, appSecret, version, baseURL string) *Client {
	return &Client{
		Name: name, AppID: appID, AppSecret: appSecret,
		Version: version, BaseURL: strings.TrimRight(baseURL, "/"),
	}
}

func (c *Client) post(path string, body any) (map[string]any, error) {
	b, _ := json.Marshal(body)
	resp, err := http.Post(c.BaseURL+path, "application/json", bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	if resp.StatusCode >= 400 {
		return nil, fmt.Errorf("%v", out["error"])
	}
	return out, nil
}

func (c *Client) Init() error {
	res, err := c.post("/init", map[string]string{
		"appId": c.AppID, "appSecret": c.AppSecret, "name": c.Name, "version": c.Version,
	})
	if err != nil {
		return err
	}
	data := res["data"].(map[string]any)
	c.SessionID = data["sessionId"].(string)
	c.SessionKey = data["sessionKey"].(string)
	return nil
}

func (c *Client) sign(payload string) (int64, string, string) {
	ts := time.Now().Unix()
	nb := make([]byte, 12)
	_, _ = rand.Read(nb)
	nonce := hex.EncodeToString(nb)
	mac := hmac.New(sha256.New, []byte(c.SessionKey))
	mac.Write([]byte(fmt.Sprintf("%d.%s.%s", ts, nonce, payload)))
	return ts, nonce, hex.EncodeToString(mac.Sum(nil))
}

func (c *Client) Login(username, password, hwid string) (map[string]any, error) {
	ts, nonce, sig := c.sign(username + ":" + hwid)
	res, err := c.post("/login", map[string]any{
		"sessionId": c.SessionID, "timestamp": ts, "nonce": nonce,
		"signature": sig, "username": username, "password": password, "hwid": hwid,
	})
	if err != nil {
		return nil, err
	}
	return res["data"].(map[string]any), nil
}
`;

      return {
        id: 'go',
        label: 'Go',
        shortExt: '.go',
        zipFileName: 'drago-auth-go-example.zip',
        sdkFileName: 'dragoauth/client.go',
        sdkCode,
        configFileName: 'go.mod',
        configCode: `module drago-example\n\ngo 1.22\n`,
        examples: {
          console: {
            title: 'Go Console App',
            fileName: 'cmd/console/main.go',
            description: 'Zero-dependency Go CLI app using standard net/http + crypto/hmac.',
            code: `package main

import (
	"bufio"
	"fmt"
	"os"
	"strings"
	"drago-example/dragoauth"
)

func main() {
	client := dragoauth.New("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}")
	if err := client.Init(); err != nil {
		panic(err)
	}
	fmt.Println("Connected! Session:", client.SessionID)

	r := bufio.NewReader(os.Stdin)
	fmt.Print("Username: ")
	u, _ := r.ReadString('\\n')
	fmt.Print("Password: ")
	p, _ := r.ReadString('\\n')

	res, err := client.Login(strings.TrimSpace(u), strings.TrimSpace(p), "GO-HWID-01")
	if err != nil {
		fmt.Println("Denied:", err)
		return
	}
	fmt.Println("Authorized:", res)
}
`,
          },
          form: {
            title: 'Go Desktop Form (Fyne GUI)',
            fileName: 'cmd/form/main.go',
            description: 'Cross-platform Go Desktop Form using fyne.io/fyne/v2.',
            code: `package main

import (
	"fmt"
	"drago-example/dragoauth"
	"fyne.io/fyne/v2/app"
	"fyne.io/fyne/v2/container"
	"fyne.io/fyne/v2/widget"
)

func main() {
	client := dragoauth.New("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}")
	_ = client.Init()

	a := app.New()
	w := a.NewWindow("${appName} — DRAGO AUTH")
	user := widget.NewEntry()
	user.SetPlaceHolder("Username")
	pass := widget.NewPasswordEntry()
	pass.SetPlaceHolder("Password")
	status := widget.NewLabel("Ready")

	btn := widget.NewButton("Sign In", func() {
		res, err := client.Login(user.Text, pass.Text, "GO-GUI-01")
		if err != nil {
			status.SetText("Denied: " + err.Error())
		} else {
			status.SetText(fmt.Sprintf("Welcome %v", res["username"]))
		}
	})
	w.SetContent(container.NewVBox(user, pass, btn, status))
	w.ShowAndRun()
}
`,
          },
          website: {
            title: 'Go Web Server (net/http)',
            fileName: 'cmd/website/main.go',
            description: 'Go HTTP web portal handling login safely on the backend.',
            code: `package main

import (
	"fmt"
	"net/http"
	"drago-example/dragoauth"
)

func main() {
	http.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost {
			c := dragoauth.New("${appName}", "${appId}", "${appSecret}", "${version}", "${apiBaseUrl}")
			_ = c.Init()
			res, err := c.Login(r.FormValue("username"), r.FormValue("password"), "GO-WEB")
			if err != nil {
				http.Error(w, err.Error(), http.StatusUnauthorized)
				return
			}
			fmt.Fprintf(w, "Authorized: %v", res)
			return
		}
		fmt.Fprint(w, "<body style='background:#080808;color:#fff;font-family:sans-serif;padding:40px'><form method='post'><h2>${appName} Go Web</h2><input name='username' placeholder='Username'/><br/><br/><input name='password' type='password' placeholder='Password'/><br/><br/><button style='background:#E50924;color:#fff;padding:10px 20px;border:0'>Login</button></form></body>")
	})
	fmt.Println("Listening on http://localhost:8080")
	_ = http.ListenAndServe(":8080", nil)
}
`,
          },
        },
        readme: `# ${appName} — Go DRAGO AUTH Examples\n\nRun Console:\n\`go run ./cmd/console\`\n\nRun Website:\n\`go run ./cmd/website\`\n`,
      };
    }

    case 'rust': {
      const sdkCode = `use hmac::{Hmac, Mac};
use rand::RngCore;
use reqwest::blocking::Client;
use serde_json::{json, Value};
use sha2::Sha256;
use std::time::{SystemTime, UNIX_EPOCH};

type HmacSha256 = Hmac<Sha256>;

pub struct DragoClient {
    http: Client,
    pub name: String,
    pub app_id: String,
    pub app_secret: String,
    pub version: String,
    pub base_url: String,
    pub session_id: String,
    pub session_key: String,
}

impl DragoClient {
    pub fn new(name: &str, app_id: &str, app_secret: &str, version: &str, base_url: &str) -> Self {
        Self {
            http: Client::new(),
            name: name.to_string(),
            app_id: app_id.to_string(),
            app_secret: app_secret.to_string(),
            version: version.to_string(),
            base_url: base_url.trim_end_matches('/').to_string(),
            session_id: String::new(),
            session_key: String::new(),
        }
    }

    pub fn init(&mut self) -> Result<(), String> {
        let res: Value = self.http
            .post(format!("{}/init", self.base_url))
            .json(&json!({
                "appId": self.app_id,
                "appSecret": self.app_secret,
                "name": self.name,
                "version": self.version
            }))
            .send()
            .map_err(|e| e.to_string())?
            .json()
            .map_err(|e| e.to_string())?;
        self.session_id = res["data"]["sessionId"].as_str().unwrap_or("").to_string();
        self.session_key = res["data"]["sessionKey"].as_str().unwrap_or("").to_string();
        if self.session_id.is_empty() {
            return Err(res.to_string());
        }
        Ok(())
    }

    pub fn login(&self, username: &str, password: &str, hwid: &str) -> Result<Value, String> {
        let ts = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
        let mut bytes = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut bytes);
        let nonce: String = bytes.iter().map(|b| format!("{:02x}", b)).collect();
        let msg = format!("{}.{}.{}:{}", ts, nonce, username, hwid);
        let mut mac = HmacSha256::new_from_slice(self.session_key.as_bytes()).unwrap();
        mac.update(msg.as_bytes());
        let sig: String = mac.finalize().into_bytes().iter().map(|b| format!("{:02x}", b)).collect();

        let resp = self.http
            .post(format!("{}/login", self.base_url))
            .json(&json!({
                "sessionId": self.session_id,
                "timestamp": ts,
                "nonce": nonce,
                "signature": sig,
                "username": username,
                "password": password,
                "hwid": hwid
            }))
            .send()
            .map_err(|e| e.to_string())?;
        let status = resp.status();
        let data: Value = resp.json().map_err(|e| e.to_string())?;
        if !status.is_success() {
            return Err(data["error"].as_str().unwrap_or("Auth error").to_string());
        }
        Ok(data)
    }
}
`;

      return {
        id: 'rust',
        label: 'Rust',
        shortExt: '.rs',
        zipFileName: 'drago-auth-rust-example.zip',
        sdkFileName: 'src/drago_auth.rs',
        sdkCode,
        configFileName: 'Cargo.toml',
        configCode: `[package]
name = "drago_auth_example"
version = "0.1.0"
edition = "2021"

[dependencies]
hmac = "0.12"
sha2 = "0.10"
rand = "0.8"
reqwest = { version = "0.12", features = ["blocking", "json"] }
serde_json = "1.0"
`,
        examples: {
          console: {
            title: 'Rust Console App',
            fileName: 'src/main.rs',
            description: 'Rust CLI authentication client using blocking reqwest + hmac.',
            code: `mod drago_auth;
use drago_auth::DragoClient;
use std::io::{self, Write};

fn main() {
    let mut client = DragoClient::new(
        "${appName}",
        "${appId}",
        "${appSecret}",
        "${version}",
        "${apiBaseUrl}",
    );
    client.init().expect("Failed to initialize DRAGO AUTH");
    println!("Connected! Session: {}", client.session_id);

    let mut username = String::new();
    let mut password = String::new();
    print!("Username: ");
    io::stdout().flush().unwrap();
    io::stdin().read_line(&mut username).unwrap();
    print!("Password: ");
    io::stdout().flush().unwrap();
    io::stdin().read_line(&mut password).unwrap();

    match client.login(username.trim(), password.trim(), "RUST-HWID-01") {
        Ok(res) => println!("Authorized: {}", res),
        Err(err) => eprintln!("Denied: {}", err),
    }
}
`,
          },
          form: {
            title: 'Rust Desktop GUI (eframe / egui)',
            fileName: 'src/bin/form_gui.rs',
            description: 'Native GPU-accelerated dark GUI window using eframe/egui.',
            code: `use eframe::egui;
#[path = "../drago_auth.rs"]
mod drago_auth;
use drago_auth::DragoClient;

struct LoginApp {
    client: DragoClient,
    user: String,
    pass: String,
    status: String,
}

impl eframe::App for LoginApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        egui::CentralPanel::default().show(ctx, |ui| {
            ui.heading("${appName} — DRAGO AUTH");
            ui.text_edit_singleline(&mut self.user);
            ui.add(egui::TextEdit::singleline(&mut self.pass).password(true));
            if ui.button("Sign In").clicked() {
                self.status = match self.client.login(&self.user, &self.pass, "RUST-GUI-01") {
                    Ok(v) => format!("Authorized: {}", v["data"]["username"]),
                    Err(e) => format!("Denied: {}", e),
                };
            }
            ui.label(&self.status);
        });
    }
}
`,
          },
          website: {
            title: 'Rust Web Server (Axum / Tiny HTTP)',
            fileName: 'src/bin/web_server.rs',
            description: 'Server-side Rust web login handler using DragoClient.',
            code: `// Add axum + tokio to Cargo.toml to run this web handler
#[path = "../drago_auth.rs"]
mod drago_auth;
use drago_auth::DragoClient;

pub fn handle_web_login(username: &str, password: &str) -> Result<String, String> {
    let mut client = DragoClient::new(
        "${appName}",
        "${appId}",
        "${appSecret}",
        "${version}",
        "${apiBaseUrl}",
    );
    client.init()?;
    let res = client.login(username, password, "RUST-WEB")?;
    Ok(res.to_string())
}
`,
          },
        },
        readme: `# ${appName} — Rust DRAGO AUTH Examples\n\nRun Console:\n\`cargo run\`\n`,
      };
    }
  }
}

export async function downloadLanguageZip(
  lang: SdkLanguageId,
  creds: ExampleCredentials
): Promise<string> {
  const bundle = buildLanguageBundle(lang, creds);
  const zip = new JSZip();
  zip.file(bundle.sdkFileName, bundle.sdkCode);
  zip.file(bundle.configFileName, bundle.configCode);
  zip.file(`console/${bundle.examples.console.fileName}`, bundle.examples.console.code);
  zip.file(`form/${bundle.examples.form.fileName}`, bundle.examples.form.code);
  zip.file(`website/${bundle.examples.website.fileName}`, bundle.examples.website.code);
  zip.file('README.md', bundle.readme);

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, bundle.zipFileName);
  return bundle.zipFileName;
}

export async function downloadAllLanguagesZip(creds: ExampleCredentials): Promise<string> {
  const zip = new JSZip();
  for (const meta of LANGUAGE_META) {
    const bundle = buildLanguageBundle(meta.id, creds);
    const folder = zip.folder(meta.id)!;
    folder.file(bundle.sdkFileName, bundle.sdkCode);
    folder.file(bundle.configFileName, bundle.configCode);
    folder.file(`console/${bundle.examples.console.fileName}`, bundle.examples.console.code);
    folder.file(`form/${bundle.examples.form.fileName}`, bundle.examples.form.code);
    folder.file(`website/${bundle.examples.website.fileName}`, bundle.examples.website.code);
    folder.file('README.md', bundle.readme);
  }
  const fileName = 'drago-auth-all-languages-examples.zip';
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(blob, fileName);
  return fileName;
}

function triggerBlobDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
