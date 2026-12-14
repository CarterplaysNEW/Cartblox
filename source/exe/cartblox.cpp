/*
 * CartbloxPlayer.exe - Cartblox launcher + game window
 *
 *   CartbloxPlayer.exe                                   install for this Windows user (cartblox:// links, Studio plugin)
 *   CartbloxPlayer.exe /uninstall                        remove the links
 *   CartbloxPlayer.exe cartblox:play?placeId=3&user=...  "Starting Cartblox..." then the game in its own window
 *   CartbloxPlayer.exe cartblox-studio:edit?placeId=3    open the place in the Studio named in cartblox.ini
 *   CartbloxPlayer.exe cartblox:play?placeId=6&year=2020 a 2020 game: the game window runs the 2020 client
 *   CartbloxPlayer.exe cartblox-studio:edit?placeId=6&year=2020   ...and Edit opens it in the 2020 Studio (Studio2020Exe)
 *
 * The game window is a native Win32 window hosting WebView2 (part of Windows 10/11).
 * Build: x86_64-w64-mingw32-g++ -std=c++17 (see source/BUILDING.md)
 */
#include "webview/webview.h"
#include <windows.h>
#include <commctrl.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <cwchar>
#include <cstdio>
#include <cstdlib>
#include <string>
#include <vector>

#define IDB_LOGO 101
#define IDC_CANCEL 201

static wchar_t g_exe[MAX_PATH], g_dir[MAX_PATH], g_ini[MAX_PATH];
static HINSTANCE g_inst;
static HWND g_wnd, g_status, g_progress, g_cancel;
static HBITMAP g_logo;
static HFONT g_font;
static HBRUSH g_white;
static int g_dpi = 96;
static bool g_2020 = false;          /* a 2020 game: the 2020 client when playing, the 2020 Studio when editing */
static int g_mode = 0;               /* 0 install, 1 play, 2 studio */
static int g_place = 1;
static std::string g_user, g_colors, g_body;
static int g_step = 0, g_tick = 0, g_done = 0, g_wantGame = 0, g_keepLoop = 0;
#define S(x) MulDiv((x), g_dpi, 96)

/* ---------- helpers ---------- */
static void ini_get(const wchar_t *key, const wchar_t *def, wchar_t *out, int n) { GetPrivateProfileStringW(L"Cartblox", key, def, out, n, g_ini); }
static bool file_exists(const wchar_t *p) { DWORD a = GetFileAttributesW(p); return a != INVALID_FILE_ATTRIBUTES && !(a & FILE_ATTRIBUTE_DIRECTORY); }
static bool dir_exists(const wchar_t *p) { DWORD a = GetFileAttributesW(p); return a != INVALID_FILE_ATTRIBUTES && (a & FILE_ATTRIBUTE_DIRECTORY); }
static void error_box(const wchar_t *msg) { MessageBoxW(g_wnd, msg, L"Cartblox", MB_OK | MB_ICONERROR); }
static std::string narrow(const wchar_t *w) { int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, nullptr, 0, nullptr, nullptr); std::string s(n ? n - 1 : 0, '\0'); if (n) WideCharToMultiByte(CP_UTF8, 0, w, -1, &s[0], n, nullptr, nullptr); return s; }
static std::wstring widen(const std::string &s) { int n = MultiByteToWideChar(CP_UTF8, 0, s.c_str(), -1, nullptr, 0); std::wstring w(n ? n - 1 : 0, L'\0'); if (n) MultiByteToWideChar(CP_UTF8, 0, s.c_str(), -1, &w[0], n); return w; }

/* ini paths may be relative to the folder this exe is in */
static void ini_path(const wchar_t *key, const wchar_t *def, wchar_t *out) {
  wchar_t raw[MAX_PATH], joined[MAX_PATH];
  ini_get(key, def, raw, MAX_PATH);
  if (PathIsRelativeW(raw)) { swprintf(joined, MAX_PATH, L"%ls\\%ls", g_dir, raw); GetFullPathNameW(joined, MAX_PATH, out, nullptr); }
  else wcscpy(out, raw);
}

/* C:\a b\c.html -> file:///C:/a%20b/c.html */
static std::string file_url(const wchar_t *path) {
  std::string u8 = narrow(path), out = "file:///";
  char buf[4];
  for (unsigned char c : u8) {
    if (c == '\\') c = '/';
    if (isalnum(c) || strchr("-._~/:", c)) out += (char)c;
    else { snprintf(buf, sizeof buf, "%%%02X", c); out += buf; }
  }
  return out;
}

static void ensure_ini() {
  if (file_exists(g_ini)) return;
  WritePrivateProfileStringW(L"Cartblox", L"ContentFolder", L"..\\thi is  uh\\test\\test2\\ver1\\content", g_ini);
  WritePrivateProfileStringW(L"Cartblox", L"StudioExe", L"..\\thi is  uh\\test\\test2\\ver1\\RobloxStudioBeta.exe", g_ini);
  WritePrivateProfileStringW(L"Cartblox", L"StudioArgs", L"\"{file}\"", g_ini);
  WritePrivateProfileStringW(L"Cartblox", L"Studio2020Exe", L"..\\im back again\\ver8\\RobloxStudioBeta.exe", g_ini);
  WritePrivateProfileStringW(L"Cartblox", L"Content2020Folder", L"..\\im back again\\ver8\\content", g_ini);
  WritePrivateProfileStringW(L"Cartblox", L"PlayerName", L"Player", g_ini);
  WritePrivateProfileStringW(L"Cartblox", L"WindowWidth", L"1280", g_ini);
  WritePrivateProfileStringW(L"Cartblox", L"WindowHeight", L"760", g_ini);
}

/* client\config.js tells the game and the website where the Studio content folder is */
static bool write_config_js() {
  wchar_t content[MAX_PATH], content20[MAX_PATH], name[128], path[MAX_PATH];
  ini_path(L"ContentFolder", L"..\\thi is  uh\\test\\test2\\ver1\\content", content);
  ini_path(L"Content2020Folder", L"..\\im back again\\ver8\\content", content20);   // the 2020 client's pictures and fonts
  ini_get(L"PlayerName", L"Player", name, 128);
  size_t L = wcslen(content);
  if (L && content[L - 1] != L'\\') wcscat(content, L"\\");
  L = wcslen(content20);
  if (L && content20[L - 1] != L'\\') wcscat(content20, L"\\");
  swprintf(path, MAX_PATH, L"%ls\\client\\config.js", g_dir);
  FILE *f = _wfopen(path, L"wb");
  if (!f) return false;
  std::string js = "/* written by CartbloxPlayer.exe - edit cartblox.ini instead */\nwindow.CARTBLOX_CONFIG = {\"contentUrl\": " +
    webview::detail::json_escape(file_url(content)) + ", \"content2020Url\": " + webview::detail::json_escape(file_url(content20)) + ", \"playerName\": " + webview::detail::json_escape(narrow(name)) + ", \"installed\": true};\n";
  fwrite(js.data(), 1, js.size(), f);
  fclose(f);
  return true;
}

/* ---------- registry: per-user URL protocols (HKCU, no admin needed) ---------- */
static bool reg_set(HKEY root, const wchar_t *sub, const wchar_t *name, const wchar_t *val) {
  HKEY k;
  if (RegCreateKeyExW(root, sub, 0, nullptr, 0, KEY_WRITE, nullptr, &k, nullptr) != ERROR_SUCCESS) return false;
  LONG r = RegSetValueExW(k, name, 0, REG_SZ, (const BYTE *)val, (DWORD)((wcslen(val) + 1) * sizeof(wchar_t)));
  RegCloseKey(k);
  return r == ERROR_SUCCESS;
}
static bool register_protocol(const wchar_t *scheme, const wchar_t *desc) {
  wchar_t key[256], val[MAX_PATH * 2];
  bool ok = true;
  swprintf(key, 256, L"Software\\Classes\\%ls", scheme);
  ok &= reg_set(HKEY_CURRENT_USER, key, nullptr, desc);
  ok &= reg_set(HKEY_CURRENT_USER, key, L"URL Protocol", L"");
  swprintf(key, 256, L"Software\\Classes\\%ls\\DefaultIcon", scheme);
  swprintf(val, MAX_PATH * 2, L"\"%ls\",0", g_exe);
  ok &= reg_set(HKEY_CURRENT_USER, key, nullptr, val);
  swprintf(key, 256, L"Software\\Classes\\%ls\\shell\\open\\command", scheme);
  swprintf(val, MAX_PATH * 2, L"\"%ls\" \"%%1\"", g_exe);
  ok &= reg_set(HKEY_CURRENT_USER, key, nullptr, val);
  return ok;
}
static const wchar_t *UNINSTALL_KEY = L"Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Cartblox";

/* the Cartblox Toolbox plugin goes into Studio's BuiltInPlugins folder and the user plugin folder */
static int install_plugin() {
  wchar_t src[MAX_PATH], studio[MAX_PATH], dst[MAX_PATH], local[MAX_PATH];
  swprintf(src, MAX_PATH, L"%ls\\studio\\CartbloxToolbox.rbxmx", g_dir);
  if (!file_exists(src)) return 0;
  int n = 0;
  ini_path(L"StudioExe", L"", studio);
  wchar_t *slash = wcsrchr(studio, L'\\');
  if (slash) {
    *slash = 0;
    swprintf(dst, MAX_PATH, L"%ls\\BuiltInPlugins", studio);
    if (dir_exists(dst)) { wcscat(dst, L"\\CartbloxToolbox.rbxmx"); if (CopyFileW(src, dst, FALSE)) n++; }
  }
  if (SUCCEEDED(SHGetFolderPathW(nullptr, CSIDL_LOCAL_APPDATA, nullptr, 0, local))) {
    swprintf(dst, MAX_PATH, L"%ls\\Roblox\\Plugins", local);
    SHCreateDirectoryExW(nullptr, dst, nullptr);
    wcscat(dst, L"\\CartbloxToolbox.rbxmx");
    if (CopyFileW(src, dst, FALSE)) n++;
  }
  return n;
}
static bool install() {
  bool ok = register_protocol(L"cartblox", L"URL:Cartblox Protocol");
  ok &= register_protocol(L"cartblox-studio", L"URL:Cartblox Studio Protocol");
  wchar_t val[MAX_PATH * 2];
  reg_set(HKEY_CURRENT_USER, UNINSTALL_KEY, L"DisplayName", L"Cartblox");
  reg_set(HKEY_CURRENT_USER, UNINSTALL_KEY, L"Publisher", L"mephone4s");
  reg_set(HKEY_CURRENT_USER, UNINSTALL_KEY, L"DisplayVersion", L"2015.12");
  swprintf(val, MAX_PATH * 2, L"\"%ls\",0", g_exe); reg_set(HKEY_CURRENT_USER, UNINSTALL_KEY, L"DisplayIcon", val);
  swprintf(val, MAX_PATH * 2, L"\"%ls\" /uninstall", g_exe); reg_set(HKEY_CURRENT_USER, UNINSTALL_KEY, L"UninstallString", val);
  reg_set(HKEY_CURRENT_USER, UNINSTALL_KEY, L"InstallLocation", g_dir);
  ok &= write_config_js();
  install_plugin();
  return ok;
}
static void uninstall() {
  RegDeleteTreeW(HKEY_CURRENT_USER, L"Software\\Classes\\cartblox");
  RegDeleteTreeW(HKEY_CURRENT_USER, L"Software\\Classes\\cartblox-studio");
  RegDeleteTreeW(HKEY_CURRENT_USER, UNINSTALL_KEY);
}

/* ---------- small base64 decoder for screenshots / videos sent from the game ---------- */
static std::vector<unsigned char> b64decode(const std::string &in) {
  static int T[256]; static bool init = false;
  if (!init) { for (int i = 0; i < 256; i++) T[i] = -1; const char *a = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; for (int i = 0; i < 64; i++) T[(unsigned char)a[i]] = i; init = true; }
  std::vector<unsigned char> out; out.reserve(in.size() * 3 / 4);
  int val = 0, bits = -8;
  for (unsigned char c : in) { if (T[c] < 0) continue; val = (val << 6) + T[c]; bits += 6; if (bits >= 0) { out.push_back((unsigned char)((val >> bits) & 0xFF)); bits -= 8; } }
  return out;
}
static std::wstring media_folder(const std::string &kind) {
  wchar_t base[MAX_PATH];
  if (FAILED(SHGetFolderPathW(nullptr, kind == "videos" ? CSIDL_MYVIDEO : CSIDL_MYPICTURES, nullptr, 0, base))) return L"";
  std::wstring dir = std::wstring(base) + L"\\Cartblox";
  SHCreateDirectoryExW(nullptr, dir.c_str(), nullptr);
  return dir;
}
static std::wstring safe_name(const std::string &n) {
  std::wstring w = widen(n), o;
  for (wchar_t c : w) o += (iswalnum(c) || c == L' ' || c == L'-' || c == L'_' || c == L'.') ? c : L'_';
  if (o.empty() || o[0] == L'.') o = L"file" + o;
  return o.substr(0, 120);
}

/* ---------- old way: Edge / Chrome app window (only if WebView2 can't start) ---------- */
static bool app_path(const wchar_t *exe, wchar_t *out) {
  wchar_t key[256]; swprintf(key, 256, L"Software\\Microsoft\\Windows\\CurrentVersion\\App Paths\\%ls", exe);
  DWORD sz = MAX_PATH * sizeof(wchar_t);
  if (RegGetValueW(HKEY_CURRENT_USER, key, nullptr, RRF_RT_REG_SZ, nullptr, out, &sz) == ERROR_SUCCESS && file_exists(out)) return true;
  sz = MAX_PATH * sizeof(wchar_t);
  return RegGetValueW(HKEY_LOCAL_MACHINE, key, nullptr, RRF_RT_REG_SZ, nullptr, out, &sz) == ERROR_SUCCESS && file_exists(out);
}
static void launch_in_browser(const std::wstring &url) {
  wchar_t browser[MAX_PATH], profile[MAX_PATH];
  ExpandEnvironmentStringsW(L"%LOCALAPPDATA%\\Cartblox\\Browser", profile, MAX_PATH);
  if (app_path(L"msedge.exe", browser) || app_path(L"chrome.exe", browser)) {
    std::wstring cmd = L"\"" + std::wstring(browser) + L"\" --app=\"" + url + L"\" --user-data-dir=\"" + profile +
      L"\" --window-size=1280,760 --no-first-run --no-default-browser-check --autoplay-policy=no-user-gesture-required --allow-file-access-from-files";
    STARTUPINFOW si = { sizeof si }; PROCESS_INFORMATION pi;
    std::vector<wchar_t> buf(cmd.begin(), cmd.end()); buf.push_back(0);
    if (CreateProcessW(nullptr, buf.data(), nullptr, nullptr, FALSE, 0, nullptr, g_dir, &si, &pi)) { CloseHandle(pi.hThread); CloseHandle(pi.hProcess); return; }
  }
  ShellExecuteW(nullptr, L"open", url.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
}

/* ---------- the game window ---------- */
static WINDOWPLACEMENT g_placement = { sizeof(WINDOWPLACEMENT) };
static LONG g_oldStyle = 0;
static void set_fullscreen(HWND hwnd, bool on) {
  if (on) {
    g_oldStyle = GetWindowLongW(hwnd, GWL_STYLE);
    GetWindowPlacement(hwnd, &g_placement);
    MONITORINFO mi = { sizeof mi };
    GetMonitorInfoW(MonitorFromWindow(hwnd, MONITOR_DEFAULTTOPRIMARY), &mi);
    SetWindowLongW(hwnd, GWL_STYLE, g_oldStyle & ~WS_OVERLAPPEDWINDOW);
    SetWindowPos(hwnd, HWND_TOP, mi.rcMonitor.left, mi.rcMonitor.top, mi.rcMonitor.right - mi.rcMonitor.left, mi.rcMonitor.bottom - mi.rcMonitor.top, SWP_NOOWNERZORDER | SWP_FRAMECHANGED);
  } else if (g_oldStyle) {
    SetWindowLongW(hwnd, GWL_STYLE, g_oldStyle);
    SetWindowPlacement(hwnd, &g_placement);
    SetWindowPos(hwnd, nullptr, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOOWNERZORDER | SWP_FRAMECHANGED);
  }
}

static std::wstring game_url() {
  wchar_t game[MAX_PATH];
  swprintf(game, MAX_PATH, L"%ls\\client\\game.html", g_dir);
  std::string u = file_url(game) + "?placeId=" + std::to_string(g_place);
  if (!g_user.empty()) u += "&user=" + g_user;
  if (!g_colors.empty()) u += "&colors=" + g_colors;
  if (!g_body.empty()) u += "&body=" + g_body;
  if (g_2020) u += "&year=2020";
  return widen(u);
}

static int run_game(HWND splash) {
  write_config_js();
  wchar_t game[MAX_PATH];
  swprintf(game, MAX_PATH, L"%ls\\client\\game.html", g_dir);
  if (!file_exists(game)) { error_box(L"Couldn't find client\\game.html next to CartbloxPlayer.exe."); return 1; }
  std::wstring url = game_url();

  // the game reads the Studio content folder straight off disk, and plays sounds without a click first
  SetEnvironmentVariableW(L"WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", L"--allow-file-access-from-files --autoplay-policy=no-user-gesture-required --disable-features=msSmartScreenProtection");
  wchar_t data[MAX_PATH];
  ExpandEnvironmentStringsW(L"%LOCALAPPDATA%\\Cartblox\\WebView2", data, MAX_PATH);
  SetEnvironmentVariableW(L"WEBVIEW2_USER_DATA_FOLDER", data);

  try {
    webview::webview w(false, nullptr);
    HWND hwnd = (HWND)w.window().value();
    w.set_title("Cartblox");
    wchar_t ws[16], hs[16];
    ini_get(L"WindowWidth", L"1280", ws, 16); ini_get(L"WindowHeight", L"760", hs, 16);
    int W = _wtoi(ws) < 640 ? 1280 : _wtoi(ws), H = _wtoi(hs) < 400 ? 760 : _wtoi(hs);
    w.set_size(800, 500, WEBVIEW_HINT_MIN);
    w.set_size(W, H, WEBVIEW_HINT_NONE);
    RECT wa; SystemParametersInfoW(SPI_GETWORKAREA, 0, &wa, 0);
    RECT wr; GetWindowRect(hwnd, &wr);
    int ww = wr.right - wr.left, wh = wr.bottom - wr.top;
    SetWindowPos(hwnd, nullptr, wa.left + ((wa.right - wa.left) - ww) / 2, wa.top + ((wa.bottom - wa.top) - wh) / 2, 0, 0, SWP_NOSIZE | SWP_NOZORDER);
    HICON big = (HICON)LoadImageW(g_inst, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXICON), GetSystemMetrics(SM_CYICON), 0);
    HICON small = (HICON)LoadImageW(g_inst, MAKEINTRESOURCEW(1), IMAGE_ICON, GetSystemMetrics(SM_CXSMICON), GetSystemMetrics(SM_CYSMICON), 0);
    SendMessageW(hwnd, WM_SETICON, ICON_BIG, (LPARAM)big);
    SendMessageW(hwnd, WM_SETICON, ICON_SMALL, (LPARAM)small);

    // no right-click menu, no browser zoom, no F5/Ctrl+F/Ctrl+P browser hotkeys
    auto ctl = w.browser_controller();
    if (ctl.ok()) {
      auto *controller = static_cast<ICoreWebView2Controller *>(ctl.value());
      ICoreWebView2 *core = nullptr;
      if (SUCCEEDED(controller->get_CoreWebView2(&core)) && core) {
        ICoreWebView2Settings *s = nullptr;
        if (SUCCEEDED(core->get_Settings(&s)) && s) {
          s->put_AreDefaultContextMenusEnabled(FALSE);
          s->put_IsZoomControlEnabled(FALSE);
          s->put_IsStatusBarEnabled(FALSE);
          ICoreWebView2Settings3 *s3 = nullptr;
          if (SUCCEEDED(s->QueryInterface(IID_ICoreWebView2Settings3, (void **)&s3)) && s3) { s3->put_AreBrowserAcceleratorKeysEnabled(FALSE); s3->Release(); }
          s->Release();
        }
        core->Release();
      }
    }

    w.bind("cbQuit", [&](const std::string &) -> std::string { w.terminate(); return "true"; });
    w.bind("cbFullscreen", [&](const std::string &req) -> std::string {
      set_fullscreen(hwnd, webview::detail::json_parse(req, "", 0) == "true"); return "true";
    });
    w.bind("cbSaveFile", [&](const std::string &req) -> std::string {
      std::string kind = webview::detail::json_parse(req, "", 0), name = webview::detail::json_parse(req, "", 1);
      std::string b64 = webview::detail::json_parse(req, "", 2), first = webview::detail::json_parse(req, "", 3);
      std::wstring dir = media_folder(kind);
      if (dir.empty()) return "false";
      std::wstring path = dir + L"\\" + safe_name(name);
      FILE *f = _wfopen(path.c_str(), first == "true" ? L"wb" : L"ab");
      if (!f) return "false";
      auto bytes = b64decode(b64);
      fwrite(bytes.data(), 1, bytes.size(), f); fclose(f);
      return webview::detail::json_escape(narrow(path.c_str()));
    });
    w.bind("cbOpenFolder", [&](const std::string &req) -> std::string {
      std::wstring dir = media_folder(webview::detail::json_parse(req, "", 0));
      if (!dir.empty()) ShellExecuteW(nullptr, L"open", dir.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
      return "true";
    });
    w.navigate(narrow(url.c_str()));
    if (splash) { g_keepLoop = 1; DestroyWindow(splash); }
    SetForegroundWindow(hwnd);
    w.run();
  } catch (const std::exception &e) {
    if (splash) { g_keepLoop = 1; DestroyWindow(splash); }
    launch_in_browser(url);
  }
  return 0;
}

static int launch_studio() {
  wchar_t studio[MAX_PATH], args[512], place[MAX_PATH], sdir[MAX_PATH];
  // 2020 games run in the 2020 client: the Studio in "im back again\ver8" unless cartblox.ini says otherwise
  const wchar_t *key = g_2020 ? L"Studio2020Exe" : L"StudioExe";
  ini_path(key, g_2020 ? L"..\\im back again\\ver8\\RobloxStudioBeta.exe" : L"", studio);
  ini_get(L"StudioArgs", L"\"{file}\"", args, 512);
  if (!file_exists(studio)) {
    wchar_t msg[MAX_PATH + 200];
    swprintf(msg, MAX_PATH + 200, L"Couldn't find the %ls at:\n%ls\n\nOpen cartblox.ini and set %ls to its RobloxStudioBeta.exe.", g_2020 ? L"2020 Studio" : L"Studio", studio, key);
    error_box(msg);
    return 0;
  }
  wcscpy(sdir, studio);
  wchar_t *slash = wcsrchr(sdir, L'\\'); if (slash) *slash = 0;
  std::wstring cmd = L"\"" + std::wstring(studio) + L"\"";
  swprintf(place, MAX_PATH, L"%ls\\places\\Place%d.rbxlx", g_dir, g_place);
  if (g_place > 0 && file_exists(place)) {
    std::wstring a = args, p = place;
    size_t at = a.find(L"{file}");
    if (at != std::wstring::npos) a.replace(at, 6, p); else a += L" \"" + p + L"\"";
    cmd += L" " + a;
  }
  STARTUPINFOW si = { sizeof si }; PROCESS_INFORMATION pi;
  std::vector<wchar_t> buf(cmd.begin(), cmd.end()); buf.push_back(0);
  if (!CreateProcessW(nullptr, buf.data(), nullptr, nullptr, FALSE, 0, nullptr, sdir, &si, &pi)) { error_box(L"Windows couldn't start Studio."); return 0; }
  CloseHandle(pi.hThread); CloseHandle(pi.hProcess);
  return 1;
}

/* ---------- launcher window (the 2015 "Starting ROBLOX..." box) ---------- */
struct Step { const wchar_t *text; int from, to, ms, action; };
enum { A_NONE, A_INSTALL, A_LAUNCH, A_STUDIO };
static Step PLAY[] = { { L"Connecting to Cartblox...", 0, 22, 420, A_NONE }, { L"Checking for updates...", 22, 48, 520, A_NONE }, { L"Starting Cartblox...", 48, 100, 650, A_LAUNCH }, { nullptr, 0, 0, 0, A_NONE } };
static Step STUDIO[] = { { L"Connecting to Cartblox...", 0, 30, 400, A_NONE }, { L"Starting Cartblox Studio...", 30, 100, 700, A_STUDIO }, { nullptr, 0, 0, 0, A_NONE } };
static Step INSTALL[] = { { L"Configuring Cartblox...", 0, 30, 600, A_NONE }, { L"Installing Cartblox...", 30, 100, 900, A_INSTALL }, { nullptr, 0, 0, 0, A_NONE } };
static Step PLAY2020[] = { { L"Connecting to Cartblox...", 0, 22, 420, A_NONE }, { L"Checking for updates...", 22, 48, 520, A_NONE }, { L"Starting the Cartblox 2020 client...", 48, 100, 650, A_LAUNCH }, { nullptr, 0, 0, 0, A_NONE } };
static Step STUDIO2020[] = { { L"Connecting to Cartblox...", 0, 30, 400, A_NONE }, { L"Starting Cartblox Studio 2020...", 30, 100, 700, A_STUDIO }, { nullptr, 0, 0, 0, A_NONE } };
static Step *steps() { return g_mode == 1 ? (g_2020 ? PLAY2020 : PLAY) : g_mode == 2 ? (g_2020 ? STUDIO2020 : STUDIO) : INSTALL; }

static void finish() {
  if (g_done) return;
  g_done = 1;
  KillTimer(g_wnd, 1);
  if (g_mode == 0) {
    MessageBoxW(g_wnd, L"Cartblox is successfully installed!\n\nGo back to the Cartblox website and click Play.", L"Cartblox", MB_OK | MB_ICONINFORMATION);
    wchar_t site[MAX_PATH];
    swprintf(site, MAX_PATH, L"%ls\\Cartblox Website.html", g_dir);
    if (file_exists(site)) ShellExecuteW(nullptr, L"open", site, nullptr, g_dir, SW_SHOWNORMAL);
  }
  DestroyWindow(g_wnd);
}
static void run_action(int a) {
  if (a == A_INSTALL && !install()) { error_box(L"Cartblox couldn't finish installing (it couldn't write to the registry or the client folder)."); g_done = 1; KillTimer(g_wnd, 1); DestroyWindow(g_wnd); }
  if (a == A_STUDIO && !launch_studio()) { g_done = 1; KillTimer(g_wnd, 1); DestroyWindow(g_wnd); }
  if (a == A_LAUNCH) { g_done = 1; KillTimer(g_wnd, 1); g_wantGame = 1; PostQuitMessage(0); }   // the splash stays up until the game window is ready
}

static LRESULT CALLBACK wnd_proc(HWND h, UINT m, WPARAM wp, LPARAM lp) {
  switch (m) {
  case WM_CREATE: {
    g_white = CreateSolidBrush(RGB(255, 255, 255));
    NONCLIENTMETRICSW ncm = { sizeof ncm };
    SystemParametersInfoW(SPI_GETNONCLIENTMETRICS, sizeof ncm, &ncm, 0);
    ncm.lfMessageFont.lfHeight = -S(13);
    g_font = CreateFontIndirectW(&ncm.lfMessageFont);
    RECT rc; GetClientRect(h, &rc);
    int W = rc.right;
    g_status = CreateWindowW(L"STATIC", L"", WS_CHILD | WS_VISIBLE | SS_CENTER, S(20), S(112), W - S(40), S(22), h, nullptr, nullptr, nullptr);
    g_progress = CreateWindowW(PROGRESS_CLASSW, nullptr, WS_CHILD | WS_VISIBLE | PBS_SMOOTH, S(40), S(140), W - S(80), S(18), h, nullptr, nullptr, nullptr);
    SendMessageW(g_progress, PBM_SETRANGE, 0, MAKELPARAM(0, 100));
    g_cancel = CreateWindowW(L"BUTTON", L"Cancel", WS_CHILD | WS_VISIBLE | BS_PUSHBUTTON, W - S(110), S(176), S(90), S(28), h, (HMENU)IDC_CANCEL, nullptr, nullptr);
    SendMessageW(g_status, WM_SETFONT, (WPARAM)g_font, TRUE);
    SendMessageW(g_cancel, WM_SETFONT, (WPARAM)g_font, TRUE);
    SetTimer(h, 1, 30, nullptr);
    return 0; }
  case WM_TIMER: {
    if (g_done) return 0;
    Step *s = steps() + g_step;
    if (!s->text) { finish(); return 0; }
    if (g_tick == 0) SetWindowTextW(g_status, s->text);
    g_tick += 30;
    int pct = s->from + (s->to - s->from) * (g_tick > s->ms ? s->ms : g_tick) / s->ms;
    SendMessageW(g_progress, PBM_SETPOS, pct, 0);
    if (g_tick >= s->ms) { int a = s->action; g_step++; g_tick = 0; if (a != A_NONE) run_action(a); }
    return 0; }
  case WM_COMMAND:
    if (LOWORD(wp) == IDC_CANCEL) { g_done = 1; g_wantGame = 0; KillTimer(h, 1); DestroyWindow(h); }
    return 0;
  case WM_CTLCOLORSTATIC: SetBkColor((HDC)wp, RGB(255, 255, 255)); SetTextColor((HDC)wp, RGB(57, 59, 61)); return (LRESULT)g_white;
  case WM_ERASEBKGND: { RECT rc; GetClientRect(h, &rc); FillRect((HDC)wp, &rc, g_white); return 1; }
  case WM_PAINT: {
    PAINTSTRUCT ps; HDC dc = BeginPaint(h, &ps);
    if (g_logo) {
      BITMAP bm; GetObject(g_logo, sizeof bm, &bm);
      HDC mem = CreateCompatibleDC(dc); HGDIOBJ old = SelectObject(mem, g_logo);
      RECT rc; GetClientRect(h, &rc);
      int lw = S(bm.bmWidth), lh = S(bm.bmHeight);
      SetStretchBltMode(dc, HALFTONE);
      StretchBlt(dc, (rc.right - lw) / 2, S(26), lw, lh, mem, 0, 0, bm.bmWidth, bm.bmHeight, SRCCOPY);
      SelectObject(mem, old); DeleteDC(mem);
    }
    EndPaint(h, &ps);
    return 0; }
  case WM_CLOSE: g_done = 1; g_wantGame = 0; KillTimer(h, 1); DestroyWindow(h); return 0;
  case WM_DESTROY: if (!g_keepLoop) PostQuitMessage(0); return 0;
  }
  return DefWindowProcW(h, m, wp, lp);
}

/* pull "key=value" out of the protocol link */
static std::string url_param(const std::wstring &u, const wchar_t *key, bool (*ok)(wchar_t)) {
  std::wstring low = u; for (auto &c : low) c = towlower(c);
  std::wstring k = std::wstring(key) + L"=";
  size_t at = low.find(k);
  if (at == std::wstring::npos) return "";
  std::string out;
  for (size_t i = at + k.size(); i < u.size() && out.size() < 60; i++) { if (!ok(u[i])) break; out += (char)u[i]; }
  return out;
}
static bool name_char(wchar_t c) { return (c < 128 && isalnum(c)) || c == L'_'; }
static bool color_char(wchar_t c) { return (c >= L'0' && c <= L'9') || c == L','; }
static int parse_place(const std::wstring &u) {
  std::string id = url_param(u, L"placeid", [](wchar_t c) { return c >= L'0' && c <= L'9'; });
  if (!id.empty()) return atoi(id.c_str());
  int last = -1;
  for (size_t i = 0; i < u.size(); i++) if (iswdigit(u[i]) && (i == 0 || !iswdigit(u[i - 1]))) last = _wtoi(u.c_str() + i);
  return last >= 0 ? last : 1;
}

int WINAPI wWinMain(HINSTANCE inst, HINSTANCE, PWSTR, int) {
  g_inst = inst;
  GetModuleFileNameW(nullptr, g_exe, MAX_PATH);
  wcscpy(g_dir, g_exe);
  wchar_t *slash = wcsrchr(g_dir, L'\\'); if (slash) *slash = 0;
  swprintf(g_ini, MAX_PATH, L"%ls\\cartblox.ini", g_dir);
  ensure_ini();

  int argc = 0; LPWSTR *argv = CommandLineToArgvW(GetCommandLineW(), &argc);
  if (argc > 1) {
    std::wstring a = argv[1];
    if (!_wcsicmp(a.c_str(), L"/uninstall") || !_wcsicmp(a.c_str(), L"-uninstall")) {
      if (MessageBoxW(nullptr, L"Remove Cartblox from this computer?\n\n(This only removes the cartblox:// links from Windows. Your files stay where they are.)", L"Cartblox", MB_YESNO | MB_ICONQUESTION) == IDYES) {
        uninstall();
        MessageBoxW(nullptr, L"Cartblox has been uninstalled.", L"Cartblox", MB_OK | MB_ICONINFORMATION);
      }
      return 0;
    }
    g_2020 = url_param(a, L"year", [](wchar_t c) { return c >= L'0' && c <= L'9'; }) == "2020";
    if (!_wcsnicmp(a.c_str(), L"cartblox-studio:", 16)) { g_mode = 2; g_place = parse_place(a.substr(16)); }
    else if (!_wcsnicmp(a.c_str(), L"cartblox:", 9)) {
      g_mode = 1; g_place = parse_place(a.substr(9));
      g_user = url_param(a, L"user", name_char); if (g_user.size() < 3 || g_user.size() > 20) g_user.clear();
      g_colors = url_param(a, L"colors", color_char);
      g_body = url_param(a, L"body", [](wchar_t c) { return c >= L'a' && c <= L'z' || c >= L'0' && c <= L'9'; }); if (g_body.size() > 12) g_body.clear();
    } else if (!_wcsicmp(a.c_str(), L"/play") && argc > 2) { g_mode = 1; g_place = _wtoi(argv[2]); }
  }
  LocalFree(argv);

  HDC sdc = GetDC(nullptr); g_dpi = GetDeviceCaps(sdc, LOGPIXELSY); ReleaseDC(nullptr, sdc);
  INITCOMMONCONTROLSEX icc = { sizeof icc, ICC_PROGRESS_CLASS | ICC_STANDARD_CLASSES };
  InitCommonControlsEx(&icc);
  g_logo = (HBITMAP)LoadImageW(inst, MAKEINTRESOURCEW(IDB_LOGO), IMAGE_BITMAP, 0, 0, LR_CREATEDIBSECTION);

  WNDCLASSW wc = {};
  wc.lpfnWndProc = wnd_proc; wc.hInstance = inst; wc.lpszClassName = L"CartbloxLauncher";
  wc.hIcon = LoadIconW(inst, MAKEINTRESOURCEW(1)); wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  RegisterClassW(&wc);
  RECT r = { 0, 0, S(470), S(222) };
  DWORD style = WS_OVERLAPPED | WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX;
  AdjustWindowRect(&r, style, FALSE);
  int w = r.right - r.left, h = r.bottom - r.top;
  RECT wa; SystemParametersInfoW(SPI_GETWORKAREA, 0, &wa, 0);
  g_wnd = CreateWindowW(L"CartbloxLauncher", g_mode == 2 ? L"Cartblox Studio" : L"Cartblox", style,
    wa.left + (wa.right - wa.left - w) / 2, wa.top + (wa.bottom - wa.top - h) / 2, w, h, nullptr, nullptr, inst, nullptr);
  ShowWindow(g_wnd, SW_SHOWNORMAL);
  SetForegroundWindow(g_wnd);
  MSG msg;
  while (GetMessageW(&msg, nullptr, 0, 0) > 0) { TranslateMessage(&msg); DispatchMessageW(&msg); }
  if (g_wantGame) return run_game(IsWindow(g_wnd) ? g_wnd : nullptr);
  return 0;
}
