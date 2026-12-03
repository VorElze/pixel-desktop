# Pixel Desktop

Widget desktop bergaya **pixel-retro-modern** untuk Windows, macOS, dan Linux: jam, kalender, agenda, to-do, catatan tempel, rak pixel, dan monitor CPU/GPU/RAM/disk yang membaca data asli dari komputer kamu.

Tiga tema siap pakai, semuanya hidup (bukan mockup):

| Krem Hangat | Midnight CRT | Pastel Arcade |
| --- | --- | --- |
| ![Krem Hangat](previews/krem-hangat.png) | ![Midnight CRT](previews/midnight-crt.png) | ![Pastel Arcade](previews/pastel-arcade.png) |
| `a` · hangat, kertas, meja kerja | `b` · gelap, CRT, grid neon | `c` · pastel, kartu, playful |

---

## Fitur

- **Jam & tanggal** — format panjang Indonesia, detik berjalan.
- **Monitor sistem live** — CPU, suhu CPU, GPU, suhu GPU, RAM, disk, plus nama VGA yang sedang dibaca. Diperbarui tiap 2,5 detik.
- **Kalender + agenda** — pilih tanggal mana pun (lampau, hari ini, nanti), tambah agenda per tanggal, tandai selesai, hapus lewat tombol `×`, dan panel "berikutnya" untuk agenda mendatang.
- **To-do hari ini** — tambah, centang, hapus lewat tombol `×`, plus bar progres.
- **Catatan tempel** — beberapa memo yang bisa langsung diketik di desktop.
- **JARINGAN** (tema B) — unduh, unggah, dan ping.
- **Rak pixel** — sprite pixel-art yang digambar dengan canvas, tanpa file gambar.
- **Menempel di desktop** — jendela fullscreen tanpa bingkai, tidak muncul di taskbar, dan di Windows selalu berada di bawah jendela lain.
- **Ikon desktop otomatis disembunyikan** saat aplikasi aktif, dan dikembalikan saat keluar (khusus Windows).
- **Autostart** saat login, plus menu tray untuk ganti tema.
- **Data tersimpan otomatis** dan dipakai bersama oleh ketiga tema.

## Kebutuhan

- Windows 10/11, macOS 11 atau lebih baru, atau Linux (X11/Wayland).
- [Node.js](https://nodejs.org) 18 atau lebih baru (termasuk npm).

## Instalasi

```bash
git clone https://github.com/VorElze/pixel-desktop.git
cd pixel-desktop
npm install
npm start
```

Atau unduh repo ini sebagai ZIP, ekstrak, lalu buka terminal di folder tersebut dan jalankan `npm install` + `npm start`.

Saat pertama dijalankan, aplikasi menutupi seluruh layar. Keluar lewat **ikon tray → Keluar**; di Windows ikon desktop akan dikembalikan otomatis.

## Dukungan per sistem operasi

| Fitur | Windows 10/11 | macOS | Linux |
| --- | --- | --- | --- |
| Widget tampil | ya | ya | ya |
| Menempel di bawah jendela lain | ya (Win32) | jendela biasa, tertutup jendela aktif | ya bila `wmctrl` terpasang (X11) |
| Menyembunyikan ikon desktop | ya | tidak | tidak |
| Ikon tray | ya | ya (dock disembunyikan) | ya (butuh AppIndicator di sebagian DE) |
| Autostart | ya | ya | ya |
| Suhu CPU | 3 jalur fallback | bila driver mengizinkan | via `/sys/class/thermal` |
| Monitor GPU | lengkap (lihat tabel GPU) | nama VGA saja | AMD lengkap, NVIDIA lengkap |

Di macOS tidak ada level jendela "desktop" di Electron, jadi widget berperilaku seperti jendela biasa: terlihat saat desktop dibuka dan tertutup saat ada jendela lain. Di Linux Wayland, compositor dapat mengabaikan permintaan "always below"; gunakan sesi X11 bila ingin perilaku penuh.

## Dukungan GPU (VGA)

Aplikasi memilih GPU yang paling informatif (GPU diskrit diutamakan, lalu VRAM terbesar) dan menampilkan namanya di panel monitor.

| Vendor | Windows | Linux | macOS |
| --- | --- | --- | --- |
| **NVIDIA** | `nvidia-smi`: pemakaian, suhu, VRAM | `nvidia-smi`: pemakaian, suhu, VRAM | nama VGA |
| **AMD Radeon** | GPU Engine counter + Adapter Memory; suhu lewat LibreHardwareMonitor (opsional) | `amdgpu` sysfs: pemakaian, suhu, VRAM | nama VGA |
| **Intel (iGPU/Arc)** | GPU Engine counter + Adapter Memory | nama VGA | nama VGA |
| **Lainnya** | GPU Engine counter / `systeminformation` | `systeminformation` | `systeminformation` |

Catatan:

- Di Windows, counter **GPU Engine** dan **GPU Adapter Memory** berlaku untuk semua vendor dan tidak butuh hak admin. Suhu GPU Intel/AMD hanya terbaca bila [LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor) sedang berjalan (namespace WMI `root/LibreHardwareMonitor`).
- Di Linux, driver `amdgpu` menyediakan `gpu_busy_percent`, `mem_info_vram_*`, dan suhu lewat `hwmon` tanpa paket tambahan.
- Tanpa salah satu sumber di atas, aplikasi tetap menampilkan nama VGA dan angka `—` untuk metrik yang tidak tersedia.

## Autostart saat login

Cara termudah, berlaku di semua OS: **ikon tray → Jalankan saat login** (centang untuk mengaktifkan).

- **Windows** — memperbarui entri login pengguna. Alternatif lewat shortcut Startup:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\app\scripts\install-autostart.ps1
  powershell -ExecutionPolicy Bypass -File .\app\scripts\remove-autostart.ps1
  ```
- **macOS** — menulis login item aplikasi; bisa juga lewat System Settings → General → Login Items.
- **Linux** — membuat `~/.config/autostart/pixel-desktop.desktop`. Hapus centang untuk membuangnya.

## Ganti tema

Tiga cara, pilih yang paling nyaman:

1. **Menu tray** → **Tema** → pilih salah satu.
2. **File konfigurasi** `app/config.json`:
   ```json
   { "theme": "b" }
   ```
3. **Argumen saat start**:
   ```bash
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
| Klik `×` pada item agenda | Hapus agenda |
| Isi jam + judul, lalu **Simpan/Tambah** | Agenda baru di tanggal terpilih |
| Klik item to-do | Tandai selesai |
| Klik `×` pada item to-do | Hapus tugas |
| Klik teks catatan | Langsung diketik, tersimpan otomatis |

Tombol `×` selalu terlihat di ujung kanan setiap baris dan berubah warna saat disorot. Tanggal yang punya agenda ditandai titik kecil di kalender.

## Lokasi data

- Windows: `%APPDATA%\pixel-desktop\data.json`
- macOS: `~/Library/Application Support/pixel-desktop/data.json`
- Linux: `~/.config/pixel-desktop/data.json`

Isinya to-do, agenda per tanggal, dan catatan. Hapus file ini untuk kembali ke data contoh. Untuk pindah komputer, salin file tersebut.

## Struktur folder

```
pixel-desktop/
├─ app/
│  ├─ main.js                  # proses utama Electron: jendela, tray, autostart, statistik
│  ├─ preload.js               # jembatan aman ke renderer
│  ├─ config.json              # tema aktif
│  ├─ assets/                  # font lokal + ikon tray
│  ├─ renderer/
│  │  ├─ live.js               # logika bersama: jam, agenda, to-do, catatan, statistik
│  │  └─ themes/               # krem-hangat.html, midnight-crt.html, pastel-arcade.html
│  └─ scripts/                 # PowerShell: Z-order, ikon desktop, autostart, GPU, font
├─ previews/                   # tangkapan layar ketiga tema
└─ package.json
```

## Troubleshooting

**Suhu CPU tampil `—`**  
Windows: aplikasi mencoba `systeminformation`, performance counter *Thermal Zone Information* (tanpa admin), lalu WMI `MSAcpi_ThermalZoneTemperature` (butuh admin). Linux: sensor dibaca dari `/sys/class/thermal`. macOS: sebagian model tidak membuka sensor tanpa `sudo`, jadi `—` adalah jawaban yang jujur.

**Suhu/pemakaian GPU kosong**  
Lihat tabel dukungan GPU di atas. Untuk NVIDIA pastikan `nvidia-smi -L` berjalan di terminal. Untuk Intel/AMD di Windows, pastikan Windows 10 1709+ dan (opsional) LibreHardwareMonitor berjalan untuk suhu.

**Nama VGA salah saat ada dua GPU**  
Aplikasi memilih GPU diskrit atau GPU dengan VRAM terbesar. Pada laptop hibrida, angka yang tampil adalah GPU yang dipilih tersebut.

**Widget tidak muncul setelah login (Windows)**  
Aplikasi menaruh jendelanya tepat di atas wallpaper dan di bawah semua jendela lain. Kalau tidak terlihat, buka `%APPDATA%\pixel-desktop\boot.log` — baris `start`, `ready-to-show`, dan `before-quit` menunjukkan aplikasi benar-benar jalan atau tidak. Untuk memunculkannya, tekan `Win+D` (tampilkan desktop) atau klik tray → **Muat ulang tampilan**.

**Ikon desktop tidak kembali setelah keluar (Windows)**  
Jalankan `powershell -ExecutionPolicy Bypass -File .\app\scripts\toggle-icons.ps1 -Hide 0`, atau klik kanan desktop → View → Show desktop icons.

**Widget tidak menempel di desktop (Linux)**  
Pasang `wmctrl` (`sudo apt install wmctrl`), lalu jalankan ulang. Di Wayland perilaku ini dibatasi compositor.

**Jendela menutupi taskbar atau tidak menempel di desktop (Windows)**  
Pastikan tidak ada aplikasi lain yang juga memaksa *always on top*. Aplikasi memasang ulang posisinya tiap 4 detik; kalau masih aneh, tekan `Win+D` lalu klik tray → *Muat ulang tampilan*.

**Layar lebih dari satu**  
Saat ini widget memakai monitor utama. Ubah `screen.getPrimaryDisplay()` di `app/main.js` bila ingin monitor lain.

**`electron.exe tidak ditemukan` saat memasang autostart**  
Jalankan `npm install` dulu di folder repo.

## Lisensi

[MIT](LICENSE). Font Silkscreen, Press Start 2P, VT323, Fredoka, dan Inter berlisensi SIL Open Font License dan disertakan secara lokal di `app/assets/fonts`.
