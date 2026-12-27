# Cara deploy Paperwork ke Vercel

Folder ini sudah jadi. Tidak ada yang perlu di-build dan tidak ada environment variable.

## Paling gampang: seret foldernya
1. Ekstrak zip-nya, lalu buka https://vercel.com/drop dan masuk ke akunmu.
2. Seret folder `paperwork-vercel` ke halaman itu.
3. Pilih tim, isi nama proyek, lalu pilih Deploy.

## Sudah pernah deploy? Begini memperbaruinya
Buka proyeknya di dashboard Vercel, lalu seret folder `paperwork-vercel` yang baru ke halaman proyek itu. Alamatnya tetap sama. Kalau diseret ke vercel.com/drop lagi, jadinya proyek baru.

## Lewat terminal
    cd paperwork-vercel
    npx vercel --prod

## Lewat GitHub
Taruh isi folder ini di akar repo, impor repo-nya di https://vercel.com/new, pilih Framework Preset "Other", lalu Deploy.

## Yang perlu kamu tahu
- Siapa pun yang punya alamatnya bisa membuka aplikasinya. File PDF tetap diproses di perangkat masing-masing dan tidak diunggah.
- Halamannya diminta tidak masuk hasil pencarian. Kalau mau bisa dicari, hapus baris `X-Robots-Tag` di `vercel.json`.
- Mesin PDF-nya, MuPDF, berlisensi AGPL. Kalau aplikasinya online, kode sumbernya harus bisa diambil pengunjung. Makanya ada `source.zip` dan tautannya di bagian bawah halaman. Jangan dihapus.
- Summarize PDF dan Translate PDF tidak muncul di sini, karena keduanya butuh Claude.
