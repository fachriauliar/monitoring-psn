import { useEffect, useMemo, useState } from "react";

const emptyForm = {
  jabatan: "Kader",
  nama_lengkap: "",
  jenis_kelamin: "",
  rw_id: "",
  rt_id: "",
  nomor_hp: "",
  tanggal_bergabung: "",
  status: "Aktif",
  alamat_lengkap: "",
  keterangan: "",
};

function formatRw(nomor) {
  return `RW ${String(nomor ?? "-").padStart(2, "0")}`;
}

function formatRt(nomor) {
  return `RT ${String(nomor ?? "-").padStart(3, "0")}`;
}

function formatDate(date) {
  if (!date) return "-";

  const value = String(date).slice(0, 10);
  const parsedDate = new Date(`${value}T00:00:00`);

  if (Number.isNaN(parsedDate.getTime())) return "-";

  return parsedDate.toLocaleDateString("id-ID");
}

function DetailRow({ label, value }) {
  return (
    <div className="data-jumantik-detail-row">
      <span>{label}</span>
      <strong>{value || "-"}</strong>
    </div>
  );
}

function FormField({ label, required, wide, children }) {
  return (
    <label className={`data-jumantik-field ${wide ? "wide" : ""}`}>
      <span>
        {label}
        {required && <b> *</b>}
      </span>

      {children}
    </label>
  );
}

export default function JumantikForm({
  mode,
  data = null,
  wilayah = [],
  saving = false,
  error = "",
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState({ ...emptyForm });

  // Mengisi form ketika membuka tambah atau edit.
  useEffect(() => {
    if (mode === "edit" && data) {
      setForm({
        jabatan: data.jabatan || "Kader",
        nama_lengkap: data.nama_lengkap || "",
        jenis_kelamin: data.jenis_kelamin || "",
        rw_id: String(data.rw_id || ""),
        rt_id: String(data.rt_id || ""),
        nomor_hp: data.nomor_hp || "",
        tanggal_bergabung: data.tanggal_bergabung?.slice(0, 10) || "",
        status: data.status || "Aktif",
        alamat_lengkap: data.alamat_lengkap || "",
        keterangan: data.keterangan || "",
      });
    } else {
      setForm({ ...emptyForm });
    }
  }, [mode, data]);

  // Mencari RW yang dipilih.
  const selectedRw = useMemo(
    () =>
      wilayah.find((rw) => String(rw.id_wilayah_rw) === String(form.rw_id)) ||
      null,
    [wilayah, form.rw_id],
  );

  // RT hanya menampilkan data dari RW yang dipilih.
  const filteredRt = selectedRw?.rt || [];

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
      ...(name === "rw_id" ? { rt_id: "" } : {}),
    }));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    if (saving) return;

    onSubmit({
      jabatan: form.jabatan,
      nama_lengkap: form.nama_lengkap.trim(),
      jenis_kelamin: form.jenis_kelamin,
      rw_id: Number(form.rw_id),
      rt_id: form.rt_id ? Number(form.rt_id) : null,
      nomor_hp: form.nomor_hp.trim(),
      tanggal_bergabung: form.tanggal_bergabung,
      status: form.status,
      alamat_lengkap: form.alamat_lengkap.trim() || null,
      keterangan: form.keterangan.trim() || null,
    });
  };

  const isDetail = mode === "detail";
  const isEdit = mode === "edit";

  return (
    <div
      className="data-jumantik-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div
        className="data-jumantik-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-jumantik-modal-title"
      >
        {/* HEADER MODAL */}
        <div className="data-jumantik-modal-header">
          <div>
            <h2 id="data-jumantik-modal-title">
              {isDetail
                ? "Informasi Kader Jumantik"
                : isEdit
                  ? "Edit Data Jumantik"
                  : "Tambah Kader Jumantik"}
            </h2>

            <p>
              {isDetail
                ? "Informasi lengkap kader Jumantik."
                : "Lengkapi data keanggotaan kader dan koordinator Jumantik."}
            </p>
          </div>

          <button
            type="button"
            className="data-jumantik-modal-close"
            onClick={onClose}
            aria-label="Tutup"
            disabled={saving}
          >
            ×
          </button>
        </div>

        {/* PESAN ERROR */}
        {error && !isDetail && (
          <div className="data-jumantik-modal-error" role="alert">
            {error}
          </div>
        )}

        {/* DETAIL JUMANTIK */}
        {isDetail ? (
          <div className="data-jumantik-detail-body">
            <div className="data-jumantik-detail-identity">
              <div className="data-jumantik-avatar">
                {data?.nama_lengkap?.charAt(0)?.toUpperCase() || "J"}
              </div>

              <div className="data-jumantik-detail-identity-info">
                <h3>{data?.nama_lengkap || "-"}</h3>

                <div className="data-jumantik-detail-badges">
                  <span
                    className={`data-jumantik-jabatan-pill ${
                      data?.jabatan === "Koordinator" ? "coordinator" : "kader"
                    }`}
                  >
                    {data?.jabatan || "Kader"}
                  </span>

                  <span
                    className={`data-jumantik-status-pill ${
                      (data?.status || "Aktif") === "Aktif"
                        ? "active"
                        : "inactive"
                    }`}
                  >
                    {data?.status || "Aktif"}
                  </span>
                </div>
              </div>
            </div>

            <div className="data-jumantik-detail-grid">
              <DetailRow label="Jenis Kelamin" value={data?.jenis_kelamin} />

              <DetailRow label="Nomor HP" value={data?.nomor_hp} />

              <DetailRow
                label="Wilayah Penugasan"
                value={`${formatRw(data?.nomor_rw)} / ${
                  data?.nomor_rt ? formatRt(data.nomor_rt) : "-"
                }`}
              />

              <DetailRow
                label="Tanggal Bergabung"
                value={formatDate(data?.tanggal_bergabung)}
              />

              <DetailRow label="Alamat Lengkap" value={data?.alamat_lengkap} />

              <DetailRow label="Keterangan" value={data?.keterangan} />
            </div>

            <div className="data-jumantik-modal-actions">
              <button
                type="button"
                className="data-jumantik-button data-jumantik-button-light"
                onClick={onClose}
              >
                Tutup
              </button>
            </div>
          </div>
        ) : (
          /* FORM TAMBAH DAN EDIT */
          <form onSubmit={handleSubmit} className="data-jumantik-form">
            <div className="data-jumantik-form-grid">
              <FormField label="Jabatan" required>
                <select
                  name="jabatan"
                  value={form.jabatan}
                  onChange={updateForm}
                  required
                >
                  <option value="Kader">Kader</option>
                  <option value="Koordinator">Koordinator</option>
                </select>
              </FormField>

              <div className="data-jumantik-form-row">
                <FormField label="Nama lengkap" required>
                  <input
                    name="nama_lengkap"
                    value={form.nama_lengkap}
                    onChange={updateForm}
                    maxLength="120"
                    placeholder="Masukkan nama lengkap"
                    required
                  />
                </FormField>

                <FormField label="Jenis kelamin" required>
                  <select
                    name="jenis_kelamin"
                    value={form.jenis_kelamin}
                    onChange={updateForm}
                    required
                  >
                    <option value="" disabled>
                      Pilih jenis kelamin
                    </option>
                    <option value="Laki-laki">Laki-laki</option>
                    <option value="Perempuan">Perempuan</option>
                  </select>
                </FormField>
              </div>

              <div className="data-jumantik-form-row">
                <FormField label="Wilayah RW" required>
                  <select
                    name="rw_id"
                    value={form.rw_id}
                    onChange={updateForm}
                    required
                  >
                    <option value="" disabled>
                      Pilih RW
                    </option>

                    {wilayah.map((rw) => (
                      <option key={rw.id_wilayah_rw} value={rw.id_wilayah_rw}>
                        {formatRw(rw.nomor_rw)}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField label="Wilayah RT">
                  <select
                    name="rt_id"
                    value={form.rt_id}
                    onChange={updateForm}
                    disabled={!form.rw_id}
                  >
                    <option value="">Pilih RT</option>

                    {filteredRt.map((rt) => (
                      <option key={rt.id_wilayah_rt} value={rt.id_wilayah_rt}>
                        {formatRt(rt.nomor_rt)}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="data-jumantik-form-row">
                <FormField label="Nomor HP" required>
                  <input
                    name="nomor_hp"
                    value={form.nomor_hp}
                    onChange={updateForm}
                    maxLength="25"
                    placeholder="08xxxxxxxxxx"
                    required
                  />
                </FormField>

                <FormField label="Tanggal bergabung" required>
                  <input
                    type="date"
                    name="tanggal_bergabung"
                    value={form.tanggal_bergabung}
                    onChange={updateForm}
                    required
                  />
                </FormField>
              </div>

              <FormField label="Alamat lengkap" wide>
                <textarea
                  name="alamat_lengkap"
                  value={form.alamat_lengkap}
                  onChange={updateForm}
                  rows="3"
                  placeholder="Masukkan alamat lengkap"
                />
              </FormField>

              <FormField label="Keterangan" wide>
                <textarea
                  name="keterangan"
                  value={form.keterangan}
                  onChange={updateForm}
                  rows="3"
                  placeholder="Tambahkan keterangan (opsional)"
                />
              </FormField>

              <FormField label="Status" required>
                <select
                  name="status"
                  value={form.status}
                  onChange={updateForm}
                  required
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </FormField>
            </div>

            <div className="data-jumantik-modal-actions">
              <button
                type="button"
                className="data-jumantik-button data-jumantik-button-light"
                onClick={onClose}
                disabled={saving}
              >
                Batal
              </button>

              <button
                type="submit"
                className="data-jumantik-button data-jumantik-button-primary"
                disabled={saving}
              >
                {saving ? "Menyimpan..." : "Simpan Data Jumantik"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
