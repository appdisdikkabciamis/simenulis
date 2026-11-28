function doGet(e) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const allSheets = ss.getSheets();
    
    // Fetch update information from the 'update' sheet
    let updateInfo = "";
    const updateSheet = ss.getSheetByName("update");
    if (updateSheet) {
      const uData = updateSheet.getDataRange().getValues();
      if (uData.length > 1) {
        const uHeaders = uData[0];
        const updateIndex = uHeaders.findIndex(h => String(h).trim().toLowerCase() === "update data");
        if (updateIndex !== -1) {
           updateInfo = uData[1][updateIndex] !== undefined ? String(uData[1][updateIndex]) : "";
        }
      }
    }

    // Fetch videos from the 'link' sheet
    let videos = [];
    const linkSheet = ss.getSheetByName("link");
    if (linkSheet) {
      const lData = linkSheet.getDataRange().getValues();
      if (lData.length > 1) {
        const lHeaders = lData[0].map(h => String(h).trim().toLowerCase());
        const linkIndex = lHeaders.indexOf("link");
        const titleIndex = lHeaders.indexOf("judul");
        
        if (linkIndex !== -1) {
          for (let i = 1; i < lData.length; i++) {
            const url = lData[i][linkIndex] !== undefined ? String(lData[i][linkIndex]).trim() : "";
            if (url !== "") {
              const title = (titleIndex !== -1 && lData[i][titleIndex] !== undefined) ? String(lData[i][titleIndex]).trim() : "";
              videos.push({ url: url, title: title });
            }
          }
        }
      }
    }

    // Fetch Instagram / Information popups from the 'ig' sheet
    let igPopups = [];
    const igSheet = allSheets.find(s => s.getName().trim().toLowerCase() === "ig");
    if (igSheet) {
      const igData = igSheet.getDataRange().getValues();
      if (igData.length > 1) {
        const igHeaders = igData[0].map(h => String(h).trim().toLowerCase());
        const linkIndex = igHeaders.findIndex(h => h === "link" || h === "url" || h === "link instagram" || h.includes("link") || h.includes("instagram"));
        const gambarIndex = igHeaders.findIndex(h => h === "gambar" || h === "foto" || h === "image" || h.includes("gambar"));
        const labelIndex = igHeaders.findIndex(h => h === "judul" || h === "label" || h === "tombol" || h === "teks" || h === "keterangan" || h === "title");
        
        for (let i = 1; i < igData.length; i++) {
          const row = igData[i];
          const link = (linkIndex !== -1 && row[linkIndex] !== undefined) ? String(row[linkIndex]).trim() : "";
          const gambar = (gambarIndex !== -1 && row[gambarIndex] !== undefined) ? String(row[gambarIndex]).trim() : "";
          const label = (labelIndex !== -1 && row[labelIndex] !== undefined) ? String(row[labelIndex]).trim() : "";
          if (gambar !== "" || link !== "") {
            igPopups.push({ gambar: gambar, link: link, label: label });
          }
        }
      }
    }

    // Fetch rejected NPSNs from 'ditolak' sheet
    let rejectedNpsns = new Set();
    const ditolakSheet = ss.getSheetByName("ditolak");
    if (ditolakSheet) {
      const dData = ditolakSheet.getDataRange().getValues();
      if (dData.length > 1) {
        const dHeaders = dData[0].map(h => String(h).trim().toLowerCase());
        const npsnIndex = dHeaders.indexOf("npsn");
        if (npsnIndex !== -1) {
          for (let i = 1; i < dData.length; i++) {
            const npsnVal = String(dData[i][npsnIndex]).trim();
            if (npsnVal) {
              rejectedNpsns.add(npsnVal);
            }
          }
        }
      }
    }

    // Helper function untuk mapping data sheet ke array of objects
    function extractSheetData(targetSheet) {
      if (!targetSheet) return { data: [], headers: [] };
      const values = targetSheet.getDataRange().getValues();
      if (values.length <= 1) return { data: [], headers: [] };
      
      const rawHeaders = values[0];
      const headers = rawHeaders.map(h => String(h).trim()).filter(Boolean);
      const rows = values.slice(1);
      
      const mappedRows = rows.map(row => {
        let obj = {};
        rawHeaders.forEach((header, index) => {
          const cleanHeader = String(header).trim();
          if (cleanHeader) {
            let cellVal = row[index];
            if (cellVal instanceof Date && !isNaN(cellVal.getTime())) {
              cellVal = Utilities.formatDate(cellVal, Session.getScriptTimeZone() || "Asia/Jakarta", "yyyy-MM-dd");
            }
            obj[cleanHeader] = cellVal !== undefined ? cellVal : "";
          }
        });
        
        // Tambahkan flag isRejected jika NPSN ada di sheet ditolak
        const npsnKey = Object.keys(obj).find(k => k.toLowerCase() === "npsn");
        obj.isRejected = false;
        if (npsnKey && obj[npsnKey]) {
          const currentNpsn = String(obj[npsnKey]).trim();
          if (rejectedNpsns.has(currentNpsn)) {
            obj.isRejected = true;
          }
        }
        
        return obj;
      });
      
      return { data: mappedRows, headers: headers };
    }

    // Sheet salur (Laporan Penerimaan Bantuan)
    const salurSheet = allSheets.find(s => s.getName().trim().toLowerCase() === "salur");
    const salurParsed = extractSheetData(salurSheet);

    // Sheet belanja (Pembelanjaan Bantuan)
    const belanjaSheet = allSheets.find(s => s.getName().trim().toLowerCase() === "belanja");
    const belanjaParsed = extractSheetData(belanjaSheet);

    // Sheet konfirmasi (Ringkasan aman publik tanpa No. WA / Nama Pengisi untuk menandai status "Sudah Konfirmasi")
    let konfirmasiSummary = [];
    const konfirmasiSheet = allSheets.find(s => s.getName().trim().toLowerCase() === "konfirmasi")
      || allSheets.find(s => s.getName().trim().toLowerCase() === "klarifikasi");
    if (konfirmasiSheet) {
      const kParsed = extractSheetData(konfirmasiSheet);
      kParsed.data.forEach(row => {
        const getK = (keys) => {
          for (let i = 0; i < keys.length; i++) {
            const matchKey = Object.keys(row).find(rk => rk.toLowerCase().trim() === keys[i]);
            if (matchKey && row[matchKey] !== undefined && String(row[matchKey]).trim() !== "") {
              return String(row[matchKey]).trim();
            }
          }
          return "";
        };
        const npsnVal = getK(["npsn"]);
        const jenisVal = getK(["jenis belum", "jenis", "kategori kendala", "kategori"]);
        if (npsnVal) {
          konfirmasiSummary.push({
            idLaporan: getK(["id konfirmasi", "id klarifikasi", "id laporan", "id"]),
            waktu: getK(["waktu", "timestamp", "tanggal"]),
            npsn: npsnVal,
            jenis: jenisVal,
            alasanUtama: getK(["kendala utama", "status / kendala utama", "alasan utama", "kategori kendala", "kategori"]),
            keterangan: getK(["penjelasan detail", "uraian kendala", "keterangan"]),
            status: getK(["status"]) || "Terkirim"
          });
        }
      });
    }

    // Sheet utama (Pengisian Data Bantuan)
    let mainSheet = ss.getActiveSheet();
    const reservedNames = ["salur", "belanja", "konfirmasi", "klarifikasi", "kendala", "update", "link", "ig", "ditolak"];
    if (reservedNames.includes(mainSheet.getName().trim().toLowerCase())) {
      mainSheet = allSheets.find(s => !reservedNames.includes(s.getName().trim().toLowerCase())) || allSheets[0];
    }
    const mainParsed = extractSheetData(mainSheet);

    // Jika request meminta parameter ?sheet=salur secara spesifik
    if (e && e.parameter && String(e.parameter.sheet).toLowerCase() === "salur") {
      return createJsonResponse({
        status: "success",
        data: salurParsed.data,
        headers: salurParsed.headers,
        salur: salurParsed.data,
        salurHeaders: salurParsed.headers,
        belanja: belanjaParsed.data,
        belanjaHeaders: belanjaParsed.headers,
        konfirmasi: konfirmasiSummary,
        klarifikasi: konfirmasiSummary,
        updateInfo: updateInfo,
        videos: videos,
        ig: igPopups,
        igPopups: igPopups
      });
    }

    // Jika request meminta parameter ?sheet=belanja secara spesifik
    if (e && e.parameter && String(e.parameter.sheet).toLowerCase() === "belanja") {
      return createJsonResponse({
        status: "success",
        data: belanjaParsed.data,
        headers: belanjaParsed.headers,
        salur: salurParsed.data,
        salurHeaders: salurParsed.headers,
        belanja: belanjaParsed.data,
        belanjaHeaders: belanjaParsed.headers,
        konfirmasi: konfirmasiSummary,
        klarifikasi: konfirmasiSummary,
        updateInfo: updateInfo,
        videos: videos,
        ig: igPopups,
        igPopups: igPopups
      });
    }

    return createJsonResponse({
      status: "success",
      data: mainParsed.data,
      headers: mainParsed.headers,
      salur: salurParsed.data,
      salurHeaders: salurParsed.headers,
      belanja: belanjaParsed.data,
      belanjaHeaders: belanjaParsed.headers,
      konfirmasi: konfirmasiSummary,
      klarifikasi: konfirmasiSummary,
      updateInfo: updateInfo,
      videos: videos,
      ig: igPopups,
      igPopups: igPopups
    });

  } catch (error) {
    return createJsonResponse({
      status: "error",
      message: error.toString()
    });
  }
}

// Helper function untuk output JSON + CORS
function createJsonResponse(responseObject) {
  return ContentService.createTextOutput(JSON.stringify(responseObject))
    .setMimeType(ContentService.MimeType.JSON);
}

// Helper: ambil atau buat folder Google Drive untuk menyimpan bukti dukung konfirmasi
function getOrCreateBuktiFolder_(ss) {
  const folderName = "Bukti Konfirmasi SiMenulis";
  let parentFolder = null;
  try {
    const ssFile = DriveApp.getFileById(ss.getId());
    const parents = ssFile.getParents();
    if (parents.hasNext()) {
      parentFolder = parents.next();
    }
  } catch (e) {
    parentFolder = null;
  }

  if (parentFolder) {
    const existing = parentFolder.getFoldersByName(folderName);
    if (existing.hasNext()) return existing.next();
    return parentFolder.createFolder(folderName);
  }

  const rootExisting = DriveApp.getFoldersByName(folderName);
  if (rootExisting.hasNext()) return rootExisting.next();
  return DriveApp.createFolder(folderName);
}

// Jalankan fungsi ini 1x dari editor Apps Script (tombol Run/Jalankan) untuk memicu izin akses Google Drive
function otorisasiDrive() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const folder = getOrCreateBuktiFolder_(ss);
  Logger.log("Otorisasi Google Drive berhasil! Folder bukti: " + folder.getName() + " (" + folder.getUrl() + ")");
}

// Menyimpan data konfirmasi kendala (sheet 'konfirmasi') atau POST umum
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Gabungkan parameter dari URLSearchParams (e.parameter) dan body JSON jika ada
    let payload = {};
    if (e && e.parameter) {
      Object.keys(e.parameter).forEach(k => {
        payload[k] = e.parameter[k];
      });
    }
    if (e && e.postData && e.postData.contents) {
      try {
        const parsed = JSON.parse(e.postData.contents);
        if (parsed && typeof parsed === "object") {
          Object.keys(parsed).forEach(k => {
            if (parsed[k] !== undefined && parsed[k] !== null) {
              payload[k] = parsed[k];
            }
          });
        }
      } catch (parseErr) {
        // Abaikan jika bukan JSON (misal application/x-www-form-urlencoded)
      }
    }

    const action = String(payload.action || payload.sheet || "").trim().toLowerCase();

    // Penanganan khusus form Konfirmasi Kendala Belum Pembelanjaan / Belum Lapor Dana -> simpan ke sheet 'konfirmasi'
    if (action === "konfirmasi" || action === "klarifikasi" || action === "kendala") {
      const npsn = String(payload.npsn || payload.NPSN || "").trim();
      const namaSekolah = String(payload.namaSekolah || payload["Nama Sekolah"] || "").trim();
      const kecamatan = String(payload.kecamatan || payload.Kecamatan || "").trim();
      const jenis = String(payload.jenis || payload["Jenis Belum"] || "").trim();
      const alasanUtama = String(payload.alasanUtama || payload["Kendala Utama"] || payload["Alasan Utama"] || payload.kategori || "").trim();
      let keterangan = String(payload.keterangan || payload["Penjelasan Detail"] || payload.uraian || "").trim();
      let pengisi = String(payload.pengisi || payload["Nama Pengisi"] || payload.pelapor || "").trim();
      let jabatan = String(payload.jabatan || payload.Jabatan || "").trim();
      let noWa = String(payload.noWa || payload["No. WhatsApp"] || "").trim();
      const buktiBase64 = String(payload.buktiBase64 || "").trim();
      const buktiName = String(payload.buktiName || "").trim();
      const buktiMimeType = String(payload.buktiMimeType || "image/jpeg").trim();

      const alasanLower = alasanUtama.toLowerCase();
      const isNoIssue = alasanLower.indexOf("tidak ada kendala") !== -1 || alasanLower.indexOf("sedang dalam proses") !== -1;

      if (!npsn || !namaSekolah || !jenis || !alasanUtama || (!isNoIssue && (!keterangan || !pengisi || !noWa))) {
        return createJsonResponse({
          status: "error",
          message: "Mohon lengkapi seluruh kolom wajib pada formulir konfirmasi."
        });
      }
      if (isNoIssue) {
        if (!keterangan) keterangan = "-";
        if (!pengisi) pengisi = "-";
        if (!jabatan) jabatan = "-";
        if (!noWa) noWa = "-";
      }

      const defaultHeaders = [
        "ID Konfirmasi",
        "Waktu",
        "NPSN",
        "Nama Sekolah",
        "Kecamatan",
        "Jenis Belum",
        "Kendala Utama",
        "Penjelasan Detail",
        "Nama Pengisi",
        "Jabatan",
        "No. WhatsApp",
        "Bukti Dukung",
        "Status",
        "Catatan Dinas"
      ];

      let konfirmasiSheet = ss.getSheets().find(s => s.getName().trim().toLowerCase() === "konfirmasi");
      if (!konfirmasiSheet) {
        konfirmasiSheet = ss.insertSheet("konfirmasi");
      }

      if (konfirmasiSheet.getLastRow() === 0) {
        konfirmasiSheet.appendRow(defaultHeaders);
        const headerRange = konfirmasiSheet.getRange(1, 1, 1, defaultHeaders.length);
        headerRange.setFontWeight("bold");
        headerRange.setBackground("#0e3f82");
        headerRange.setFontColor("#ffffff");
        konfirmasiSheet.setFrozenRows(1);
      }

      const tz = Session.getScriptTimeZone() || "Asia/Jakarta";
      const now = new Date();
      const waktu = Utilities.formatDate(now, tz, "yyyy-MM-dd HH:mm:ss");
      const randCode = String(Math.floor(1000 + Math.random() * 9000));
      const idLaporan = "KNF-" + Utilities.formatDate(now, tz, "yyMMdd") + "-" + randCode;

      // Upload bukti dukung (foto/screenshot/PDF) ke Google Drive jika dilampirkan
      let buktiUrl = "";
      if (buktiBase64) {
        try {
          const cleanBase64 = buktiBase64.replace(/^data:[^;]+;base64,/, "");
          const bytes = Utilities.base64Decode(cleanBase64);
          let ext = "jpg";
          if (buktiMimeType.indexOf("jpeg") !== -1 || buktiMimeType.indexOf("jpg") !== -1) ext = "jpg";
          else if (buktiMimeType.indexOf("png") !== -1) ext = "png";
          else if (buktiMimeType.indexOf("webp") !== -1) ext = "webp";
          else if (buktiMimeType.indexOf("pdf") !== -1) ext = "pdf";
          else if (buktiName && buktiName.indexOf(".") !== -1) {
            ext = buktiName.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
          }

          const safeSchool = namaSekolah.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").substring(0, 40);
          const finalFileName = idLaporan + "_" + (npsn || "NPSN") + "_" + safeSchool + "." + ext;
          const blob = Utilities.newBlob(bytes, buktiMimeType || "image/jpeg", finalFileName);
          const folder = getOrCreateBuktiFolder_(ss);
          const uploadedFile = folder.createFile(blob);
          try {
            uploadedFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          } catch (shareErr) {
            // Abaikan jika kebijakan domain membatasi sharing publik; link Drive tetap tersimpan
          }
          buktiUrl = uploadedFile.getUrl();
        } catch (uploadErr) {
          return createJsonResponse({
            status: "error",
            message: "Gagal mengunggah file bukti dukung ke Google Drive: " + uploadErr.toString()
          });
        }
      }

      let lastCol = Math.max(konfirmasiSheet.getLastColumn(), 1);
      let sheetHeaders = konfirmasiSheet.getRange(1, 1, 1, lastCol).getValues()[0];

      // Jika sheet 'konfirmasi' sudah ada sebelumnya tanpa kolom 'Bukti Dukung', tambahkan otomatis
      const hasBuktiCol = sheetHeaders.some(h => {
        const hl = String(h || "").trim().toLowerCase();
        return hl.includes("bukti") || hl.includes("lampiran") || hl.includes("foto") || hl.includes("screenshot");
      });
      if (!hasBuktiCol) {
        const newColIdx = lastCol + 1;
        const newHeaderCell = konfirmasiSheet.getRange(1, newColIdx);
        newHeaderCell.setValue("Bukti Dukung");
        newHeaderCell.setFontWeight("bold");
        newHeaderCell.setBackground("#0e3f82");
        newHeaderCell.setFontColor("#ffffff");
        sheetHeaders.push("Bukti Dukung");
        lastCol = newColIdx;
      }

      const valueMap = {
        "id konfirmasi": idLaporan,
        "id klarifikasi": idLaporan,
        "id laporan": idLaporan,
        "id": idLaporan,
        "waktu": waktu,
        "timestamp": waktu,
        "tanggal": waktu,
        "npsn": npsn,
        "nama sekolah": namaSekolah,
        "sekolah": namaSekolah,
        "kecamatan": kecamatan,
        "jenis belum": jenis,
        "jenis": jenis,
        "kendala utama": alasanUtama,
        "status / kendala utama": alasanUtama,
        "alasan utama": alasanUtama,
        "kategori kendala": alasanUtama,
        "kategori": alasanUtama,
        "penjelasan detail": keterangan,
        "uraian kendala": keterangan,
        "keterangan": keterangan,
        "nama pengisi": pengisi,
        "nama pelapor": pengisi,
        "pelapor": pengisi,
        "jabatan": jabatan,
        "no. whatsapp": noWa,
        "no whatsapp": noWa,
        "whatsapp": noWa,
        "no wa": noWa,
        "no. wa": noWa,
        "telepon": noWa,
        "bukti dukung": buktiUrl,
        "bukti": buktiUrl,
        "lampiran": buktiUrl,
        "foto": buktiUrl,
        "screenshot": buktiUrl,
        "status": "Terkirim",
        "catatan dinas": "",
        "tindak lanjut": ""
      };

      const rowValues = sheetHeaders.map(h => {
        const cleanH = String(h || "").trim();
        const keyLower = cleanH.toLowerCase();
        if (valueMap.hasOwnProperty(keyLower)) {
          return valueMap[keyLower];
        }
        return payload[cleanH] !== undefined ? String(payload[cleanH]) : "";
      });

      const nextRow = konfirmasiSheet.getLastRow() + 1;
      const targetRange = konfirmasiSheet.getRange(nextRow, 1, 1, rowValues.length);

      // Format teks untuk NPSN, No. WhatsApp, dan Waktu agar angka 0 di depan & format tanggal aman
      sheetHeaders.forEach((h, idx) => {
        const hl = String(h || "").trim().toLowerCase();
        if (hl === "npsn" || hl.includes("whatsapp") || hl.includes("wa") || hl.includes("telepon") || hl === "waktu" || hl === "timestamp") {
          konfirmasiSheet.getRange(nextRow, idx + 1).setNumberFormat("@");
        }
      });

      targetRange.setValues([rowValues]);

      return createJsonResponse({
        status: "success",
        message: "Konfirmasi kendala berhasil disimpan.",
        idLaporan: idLaporan,
        waktu: waktu,
        buktiUrl: buktiUrl,
        record: {
          idLaporan: idLaporan,
          waktu: waktu,
          npsn: npsn,
          jenis: jenis,
          alasanUtama: alasanUtama,
          keterangan: keterangan,
          status: "Terkirim"
        }
      });
    }

    // Fallback POST umum ke sheet aktif
    const sheet = ss.getActiveSheet();
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    
    const newRow = headers.map(header => {
      const paramName = String(header).trim();
      return payload[paramName] || "";
    });
    
    sheet.appendRow(newRow);
    
    return createJsonResponse({
      status: "success",
      message: "Data berhasil ditambahkan"
    });
  } catch (error) {
    return createJsonResponse({
      status: "error",
      message: error.toString()
    });
  } finally {
    try { lock.releaseLock(); } catch (err) {}
  }
}
