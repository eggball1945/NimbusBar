# ⛅ NimbusBar

![GNOME Shell](https://img.shields.io/badge/GNOME%20Shell-45%20|%2046%20|%2047%20|%2048-4A86CF?logo=gnome&logoColor=white)
![Dart Native](https://img.shields.io/badge/Backend-Dart%20Native%20Binary-0175C2?logo=dart&logoColor=white)
![Architecture](https://img.shields.io/badge/Arch-Linux%20x86__64-FCC624?logo=linux&logoColor=black)
![UI](https://img.shields.io/badge/Style-Glass%20%7C%20Open%20Bar-2E3440)

**NimbusBar** adalah ekstensi **GNOME Shell** ringan dan modern yang menampilkan cuaca live, jam real-time, kelembapan, serta kecepatan angin langsung di **GNOME Top Bar**. Ditenagai oleh *native binary* Dart untuk pengambilan data asinkron, animasi cuaca vektor berbasis **Cairo** yang hemat CPU, mode **Glass** transparan, serta sinkronisasi otomatis dengan ekstensi **Open Bar**.

> **Nama Repositori GitHub:** `nimbus-bar`  
> **UUID Ekstensi saat ini:** `dart-weather@lawliet.local`

---

## ✨ Fitur Utama

- **Indikator Top Bar yang Ringkas** — Menampilkan ikon kondisi cuaca, suhu, dan nama kota (opsional) di posisi **Kiri**, **Tengah**, atau **Kanan** GNOME Top Bar.
- **Animasi Cuaca Vektor (Cairo) Hemat CPU** — Ilustrasi animasi *real-time* untuk cerah (matahari berputar / bulan sabit & bintang berkelip), berawan, gerimis, hujan dengan sudut mengikuti angin, badai petir, hingga hembusan angin. Animasi hanya aktif saat *popup* dibuka sehingga **penggunaan CPU 0%** saat tertutup.
- **Palet Warna Adaptif Siang & Malam** — Tampilan kartu otomatis menyesuaikan kondisi cuaca dan waktu (**Siang / Malam**) secara natural.
- **4 Mode Tampilan + Sinkronisasi Open Bar** — Mendukung mode **Glass**, **Glass Gelap**, **Solid**, dan **Terhubung ke Open Bar** (`openbar@neuromorph`) yang menyelaraskan warna latar, opasitas, *border*, serta *border-radius* secara otomatis.
- **Jam Live & Zona Waktu Indonesia** — Jam digital *real-time* per detik yang otomatis menampilkan label **WIB / WITA / WIT** sesuai zona waktu kota.
- **Pencarian Kota Instan & Deteksi Otomatis** — Cari cuaca kota mana pun langsung dari kartu *popup*, atau kembali ke deteksi lokasi otomatis (`auto`) dengan satu klik.
- **Backend Binary Dart Native** — Pengambilan data cuaca dijalankan secara asinkron melalui `Gio.Subprocess` sehingga tidak pernah membekukan antarmuka GNOME Shell.
- **Pengaturan GTK4 / Libadwaita** — Jendela preferensi native yang rapi untuk mengatur lokasi default, interval pembaruan, posisi panel, mode tampilan, dan opasitas Glass.

---

## 🎨 Mode Tampilan

| Mode | Deskripsi |
| :--- | :--- |
| **Glass (Transparan)** | Kartu transparan adaptif mengikuti kondisi cuaca dengan tingkat opasitas yang dapat diatur (`45%` – `96%`). |
| **Glass Gelap (Transparan)** | Tampilan transparan bernuansa gelap yang elegan dengan opasitas dapat disesuaikan. |
| **Terhubung ke Open Bar** | Membaca konfigurasi dari ekstensi `openbar@neuromorph` secara langsung untuk menyinkronkan warna, transparansi, bingkai, dan sudut kartu. |
| **Solid** | Palet warna solid yang berubah otomatis mengikuti cuaca dan waktu siang/malam. |

---

## 📋 Prasyarat

- **GNOME Shell** versi `45`, `46`, `47`, atau `48`
- **Linux x86_64** (untuk menjalankan *native binary* `bin/dart-weather`)
- *(Opsional)* Ekstensi [Open Bar](https://extensions.gnome.org/extension/6580/open-bar/) (`openbar@neuromorph`) jika ingin memakai mode sinkronisasi Open Bar.

---

## 🚀 Instalasi

### 1. Clone Repositori ke Direktori Ekstensi GNOME

```bash
git clone https://github.com/<username>/nimbus-bar.git \
  ~/.local/share/gnome-shell/extensions/dart-weather@lawliet.local
```

> Ganti `<username>` dengan username GitHub Anda.

### 2. Pastikan Binary Dapat Dieksekusi & Kompilasi Schema (jika diperlukan)

```bash
cd ~/.local/share/gnome-shell/extensions/dart-weather@lawliet.local
chmod +x bin/dart-weather
glib-compile-schemas schemas/
```

### 3. Aktifkan Ekstensi

Restart sesi GNOME Shell (logout lalu login kembali pada Wayland, atau tekan `Alt + F2` lalu ketik `r` pada X11), kemudian aktifkan ekstensi:

```bash
gnome-extensions enable dart-weather@lawliet.local
```

Untuk membuka jendela pengaturan:

```bash
gnome-extensions prefs dart-weather@lawliet.local
```

---

## ⚙️ Pengaturan

Semua konfigurasi tersedia di jendela **Preferences** (dapat dibuka melalui ikon `⚙` di pojok kanan atas kartu cuaca):

| Pengaturan | Key GSettings | Default | Keterangan |
| :--- | :--- | :--- | :--- |
| **Lokasi Default** | `default-city` | `auto` | Gunakan `auto` untuk deteksi otomatis, atau isi nama kota (mis. `Karawang`, `Depok`, `Jakarta`). |
| **Interval Pembaruan** | `refresh-interval` | `60` | Jeda sinkronisasi otomatis cuaca live dalam detik (`30` – `600` detik). |
| **Posisi di Top Bar** | `panel-position` | `right` | Pilihan posisi indikator: `left`, `center`, atau `right`. |
| **Tampilkan Nama Kota** | `show-city-in-panel` | `true` | Menampilkan atau menyembunyikan nama kota di samping suhu pada Top Bar. |
| **Mode Tampilan** | `visual-style` | `glass` | Pilihan gaya kartu: `glass`, `glass-dark`, `openbar`, atau `solid`. |
| **Opasitas Glass (%)** | `glass-opacity` | `82` | Tingkat transparansi kartu pada mode Glass / Glass Gelap (`45` – `96`). |

---

## 📁 Struktur Proyek

```text
nimbus-bar/
├── bin/
│   └── dart-weather                                   # Binary native Dart (Linux x86_64) pengambil data cuaca
├── schemas/
│   ├── gschemas.compiled                              # Schema GSettings terkompilasi
│   └── org.gnome.shell.extensions.dart-weather.gschema.xml
├── extension.js                                       # Logika utama ekstensi, UI kartu, animasi Cairo & integrasi Open Bar
├── metadata.json                                      # Metadata ekstensi & versi GNOME Shell yang didukung
├── prefs.js                                           # Jendela preferensi GTK4 / Libadwaita
├── stylesheet.css                                     # Gaya dasar Top Bar dan kartu popup
└── README.md                                          # Dokumentasi proyek
```

---

## 🛠️ Pengembangan & Debugging

Untuk memantau log ekstensi secara langsung saat pengembangan:

```bash
journalctl -f -o cat /usr/bin/gnome-shell
```

Jika Anda mengubah file `.gschema.xml`, kompilasi ulang schema dengan:

```bash
glib-compile-schemas schemas/
```

---

## 📄 Lisensi

Proyek ini dirilis untuk penggunaan bebas dan pengembangan komunitas. Silakan tambahkan file `LICENSE` (misalnya MIT License) sesuai kebutuhan repositori GitHub Anda.
