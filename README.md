# Pixel Desktop

Widget desktop bergaya **pixel-retro-modern** untuk Windows: jam, kalender, agenda, to-do, catatan tempel, rak pixel, dan monitor CPU/GPU/RAM/disk yang membaca data asli dari komputer kamu.

Tiga tema siap pakai, semuanya hidup (bukan mockup):

| Krem Hangat | Midnight CRT | Pastel Arcade |
| --- | --- | --- |
| ![Krem Hangat](previews/krem-hangat.png) | ![Midnight CRT](previews/midnight-crt.png) | ![Pastel Arcade](previews/pastel-arcade.png) |
| `a` · hangat, kertas, meja kerja | `b` · gelap, CRT, grid neon | `c` · pastel, kartu, playful |

---

## Fitur

- **Jam & tanggal** — format panjang Indonesia, detik berjalan.
- **Monitor sistem live** — CPU, suhu CPU, GPU, suhu GPU, RAM, disk. Diperbarui tiap 2,5 detik.
- **Kalender + agenda** — pilih tanggal mana pun (lampau, hari ini, nanti), tambah agenda per tanggal, tandai selesai, dan panel "berikutnya" untuk agenda mendatang.
- **To-do hari ini** — tambah, centang, hapus, plus bar progres.
- **Catatan tempel** — beberapa memo yang bisa langsung diketik di desktop.
- **JARINGAN** (tema B) — unduh, unggah, dan ping.
- **Rak pixel** — sprite pixel-art yang digambar dengan canvas, tanpa file gambar.
- **Menempel di desktop** — jendela fullscreen tanpa bingkai, tidak muncul di taskbar, dan selalu di bawah jendela lain (Windows).
- **Ikon desktop otomatis disembunyikan** saat aplikasi aktif, dan dikembalikan saat keluar (Windows).
- **Autostart** saat login, plus menu tray untuk ganti tema.
- **Data tersimpan otomatis** dan dipakai bersama oleh ketiga tema.

## Kebutuhan

- Windows 10/11 (utama). macOS/Linux bisa menjalankan aplikasinya, tetapi fitur "menempel di desktop" dan sembunyikan ikon hanya tersedia di Windows.
- [Node.js](https://nodejs.org) 18 atau lebih baru (termasuk npm).
- NVIDIA GPU opsional — kalau ada `nvidia-smi`, suhu & pemakaian GPU dibaca langsung dari driver.

## Instalasi

```powershell
git clone https://github.com/VorElze/pixel-desktop.git
cd pixel-desktop
npm install
npm start
```

Atau unduh repo ini sebagai ZIP, ekstrak, lalu buka terminal di folder tersebut dan jalankan `npm install` + `npm start`.

Saat pertama dijalankan, aplikasi menutupi seluruh layar dan ikon desktop disembunyikan. Keluar lewat **ikon tray → Keluar**; ikon desktop akan dikembalikan otomatis.

### Autostart saat login (Windows)

```powershell
powershell -ExecutionPolicy Bypass -File .\app\scripts\install-autostart.ps1
```

Shortcut `Pixel Desktop.lnk` dibuat di folder Startup milikmu. Untuk melepas:

```powershell
powershell -ExecutionPolicy Bypass -File .\app\scripts\remove-autostart.ps1
```

macOS: System Settings → General → Login Items → tambahkan `npm start` lewat skrip pembungkus, atau buat LaunchAgent. Linux: tambahkan perintah start ke *Startup Applications* di desktop environment kamu.

## Ganti tema

Tiga cara, pilih yang paling nyaman:

1. **Menu tray** (ikon di pojok kanan bawah) → **Tema** → pilih salah satu.
2. **File konfigurasi** `app/config.json`:
   ```json
   { "theme": "b" }
   ```
3. **Argumen saat start**:
   ```powershell
   npm start -- --theme=c
   ```

Pilihan tema terakhir otomatis diingat. Ketiga tema memakai data yang sama, jadi to-do dan agenda tidak hilang saat berganti tampilan.

## Cara pakai widget

| Aksi | Hasil |
| --- | --- |
| Klik tanggal di kalender | Menampilkan agenda tanggal tersebut |
| Tombol `‹` `›` | Pindah bulan |
| Tombol `·` | Kembali ke hari ini |
| Klik item agenda | Tandai selesai / batal |
| Klik `×` pada item | Hapus agenda |
| Isi jam + judul, lalu **Simpan/Tambah** | Agenda baru di tanggal terpilih |
| Klik item to-do | Tandai selesai |
| Klik `×` pada to-do | Hapus tugas |
| Klik teks catatan | Langsung diketik, tersimpan otomatis |

Tanggal yang punya agenda ditandai titik kecil di kalender.

## Lokasi data

```
%APPDATA%\pixel-desktop\data.json
```

Isinya to-do, agenda per tanggal, dan catatan. Hapus file ini untuk kembali ke data contoh. Untuk pindah komputer, salin file tersebut.

## Struktur folder

```
pixel-desktop/
├─ app/
│  ├─ main.js                  # proses utama Electron: jendela, tray, statistik
│  ├─ preload.js               # jembatan aman ke renderer
│  ├─ config.json              # tema aktif
│  ├─ assets/                  # font lokal + ikon tray
│  ├─ renderer/
│  │  ├─ live.js               # logika bersama: jam, agenda, to-do, catatan, statistik
│  │  └─ themes/               # krem-hangat.html, midnight-crt.html, pastel-arcade.html
│  └─ scripts/                 # PowerShell: Z-order, ikon desktop, autostart, unduh font
├─ previews/                   # tangkapan layar ketiga tema
└─ package.json
```

## Troubleshooting

**Suhu CPU tampil `—`**  
Sebagian laptop tidak mengekspos sensor suhu ke aplikasi biasa. Aplikasi sudah mencoba tiga jalur: `systeminformation`, performance counter *Thermal Zone Information* (tanpa admin), lalu WMI `MSAcpi_ThermalZoneTemperature` (butuh admin). Kalau ketiganya kosong, jalankan terminal sebagai Administrator atau biarkan `—`.

**Suhu/pemakaian GPU kosong**  
Tanpa NVIDIA, data GPU bergantung pada driver. Pastikan `nvidia-smi` bisa dijalankan di terminal (`nvidia-smi -L`).

**Ikon desktop tidak kembali setelah keluar**  
Jalankan `powershell -ExecutionPolicy Bypass -File .\app\scripts\toggle-icons.ps1 -Hide 0`, atau klik kanan desktop → View → Show desktop icons.

**Jendela menutupi taskbar atau tidak menempel di desktop**  
Pastikan tidak ada aplikasi lain yang juga memaksa *always on top*. Aplikasi memasang ulang posisinya tiap 4 detik; kalau masih aneh, tekan `Win+D` lalu klik tray → *Muat ulang tampilan*.

**Layar lebih dari satu**  
Saat ini widget memakai monitor utama. Pindahkan jendela secara manual atau ubah `screen.getPrimaryDisplay()` di `app/main.js` bila ingin monitor lain.

**`electron.exe tidak ditemukan` saat memasang autostart**  
Jalankan `npm install` dulu di folder repo.

## Lisensi

[MIT](LICENSE). Font Silkscreen, Press Start 2P, VT323, Fredoka, dan Inter berlisensi SIL Open Font License dan disertakan secara lokal di `app/assets/fonts`.

Ide visual terinspirasi reel desktop-widget oleh [@claratwork](https://www.instagram.com/reel/DgPwPFVAvfA/); kode, tata letak, dan sprite di repo ini dibuat ulang dari nol.
