import { useEffect, useState } from "react";
import { X } from "lucide-react";

const emptyRwForm = {
  nomor_rw: "",
  nama_ketua_rw: "",
  telepon_ketua_rw: "",
  alamat_sekretariat: "",
  keterangan: "",
};

const emptyRtForm = {
  nomor_rt: "",
  nama_ketua_rt: "",
  telepon_ketua_rt: "",
  jumlah_rumah: 0,
  alamat_wilayah: "",
  keterangan: "",
};

const formatRw = (nomor) => `RW ${String(nomor ?? "").padStart(2, "0")}`;

const formatRt = (nomor) => `RT ${String(nomor ?? "").padStart(3, "0")}`;

function FormField({ label, required = false, wide = false, children }) {
  return (
    <label className={`data-wilayah-field ${wide ? "wide" : ""}`}>
      <span>
        {label}
        {required && <b> *</b>}
      </span>

      {children}
    </label>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="data-wilayah-detail-row">
      <span>{label}</span>
      <strong>{value || "-"}</strong>
    </div>
  );
}

export default function WilayahForm({
  mode,
  data = null,
  selectedRw = null,
  saving = false,
  onClose,
  onSubmit,
}) {
  const isDetail = mode === "detail-rw" || mode === "detail-rt";
  const isRw = mode === "rw" || mode === "detail-rw";
  const isEdit = Boolean(data);

  const [form, setForm] = useState(isRw ? emptyRwForm : emptyRtForm);

  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!data || isDetail) {
      setForm(isRw ? { ...emptyRwForm } : { ...emptyRtForm });
      return;
    }

    setForm(
      isRw
        ? {
            ...emptyRwForm,
            ...data,
          }
        : {
            ...emptyRtForm,
            ...data,
          },
    );

    setFormError("");
  }, [mode, data, isRw, isDetail]);

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving || isDetail) return;

    setFormError("");

    try {
      if (isRw) {
        const nomorRw = Number(form.nomor_rw);

        if (!nomorRw || nomorRw < 1) {
          throw new Error("Nomor RW wajib diisi.");
        }

        await onSubmit({
          nomor_rw: nomorRw,
          nama_ketua_rw: form.nama_ketua_rw?.trim() || null,
          telepon_ketua_rw: form.telepon_ketua_rw?.trim() || null,
          alamat_sekretariat: form.alamat_sekretariat?.trim() || null,
          keterangan: form.keterangan?.trim() || null,
        });

        return;
      }

      const nomorRt = String(form.nomor_rt || "").trim();

      if (!nomorRt) {
        throw new Error("Nomor RT wajib diisi.");
      }

      await onSubmit({
        nomor_rt: nomorRt,
        nama_ketua_rt: form.nama_ketua_rt?.trim() || null,
        telepon_ketua_rt: form.telepon_ketua_rt?.trim() || null,
        jumlah_rumah: Number(form.jumlah_rumah || 0),
        alamat_wilayah: form.alamat_wilayah?.trim() || null,
        keterangan: form.keterangan?.trim() || null,
      });
    } catch (error) {
      setFormError(error.message || "Terjadi kesalahan pada form.");
    }
  };

  const modalTitle = isDetail
    ? isRw
      ? `Detail ${formatRw(data?.nomor_rw)}`
      : `Detail ${formatRt(data?.nomor_rt)}`
    : isRw
      ? isEdit
        ? "Edit Data RW"
        : "Tambah Data RW"
      : isEdit
        ? "Edit Data RT"
        : "Tambah Data RT";

  return (
    <div
      className="data-wilayah-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <div
        className="data-wilayah-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="data-wilayah-modal-title"
      >
        {/* HEADER MODAL */}

        <div className="data-wilayah-modal-header">
          <div>
            <h2 id="data-wilayah-modal-title">{modalTitle}</h2>

            {!isDetail && (
              <p className="data-wilayah-modal-description">
                {isRw
                  ? "Lengkapi informasi wilayah RW."
                  : "Lengkapi informasi wilayah RT."}
              </p>
            )}
          </div>

          <button
            type="button"
            className="data-wilayah-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup"
          >
            <X size={19} />
          </button>
        </div>

        {/* ERROR FORM */}

        {formError && (
          <div className="data-wilayah-modal-error" role="alert">
            <span>⚠</span>
            <p>{formError}</p>

            <button type="button" onClick={() => setFormError("")}>
              ×
            </button>
          </div>
        )}

        {/* DETAIL RW */}

        {mode === "detail-rw" && (
          <div className="data-wilayah-detail-body">
            <DetailRow label="Nomor RW" value={formatRw(data?.nomor_rw)} />

            <DetailRow label="Nama Ketua RW" value={data?.nama_ketua_rw} />

            <DetailRow label="Nomor Telepon" value={data?.telepon_ketua_rw} />

            <DetailRow
              label="Alamat Sekretariat"
              value={data?.alamat_sekretariat}
            />

            <DetailRow
              label="Jumlah RT"
              value={`${data?.jumlah_rt ?? data?.rt?.length ?? 0} RT`}
            />

            <DetailRow label="Keterangan" value={data?.keterangan} />
          </div>
        )}

        {/* DETAIL RT */}

        {mode === "detail-rt" && (
          <div className="data-wilayah-detail-body">
            <DetailRow label="Nomor RT" value={formatRt(data?.nomor_rt)} />

            <DetailRow
              label="Wilayah RW"
              value={formatRw(selectedRw?.nomor_rw)}
            />

            <DetailRow label="Nama Ketua RT" value={data?.nama_ketua_rt} />

            <DetailRow label="Nomor Telepon" value={data?.telepon_ketua_rt} />

            <DetailRow label="Jumlah Rumah" value={data?.jumlah_rumah ?? 0} />

            <DetailRow label="Alamat Wilayah" value={data?.alamat_wilayah} />

            <DetailRow label="Keterangan" value={data?.keterangan} />
          </div>
        )}

        {/* FORM RW */}

        {mode === "rw" && (
          <form onSubmit={handleSubmit} className="data-wilayah-form">
            <div className="data-wilayah-form-grid">
              <FormField label="Nomor RW" required>
                <input
                  name="nomor_rw"
                  type="number"
                  min="1"
                  value={form.nomor_rw ?? ""}
                  onChange={updateForm}
                  placeholder="Contoh: 01"
                  required
                />
              </FormField>

              <FormField label="Nama Ketua RW">
                <input
                  name="nama_ketua_rw"
                  value={form.nama_ketua_rw || ""}
                  onChange={updateForm}
                  placeholder="Masukkan nama ketua RW"
                />
              </FormField>

              <FormField label="Nomor Telepon Ketua RW">
                <input
                  name="telepon_ketua_rw"
                  value={form.telepon_ketua_rw || ""}
                  onChange={updateForm}
                  placeholder="08xxxxxxxxxx"
                />
              </FormField>

              <FormField label="Alamat Sekretariat RW" wide>
                <textarea
                  name="alamat_sekretariat"
                  value={form.alamat_sekretariat || ""}
                  onChange={updateForm}
                  placeholder="Masukkan alamat sekretariat RW"
                  rows="2"
                />
              </FormField>

              <FormField label="Keterangan" wide>
                <textarea
                  name="keterangan"
                  value={form.keterangan || ""}
                  onChange={updateForm}
                  placeholder="Tambahkan keterangan (opsional)"
                  rows="2"
                />
              </FormField>
            </div>

            <div className="data-wilayah-modal-actions">
              <button
                type="button"
                className="data-wilayah-button data-wilayah-button-light"
                onClick={onClose}
                disabled={saving}
              >
                Batal
              </button>

              <button
                type="submit"
                className="data-wilayah-button data-wilayah-button-primary"
                disabled={saving}
              >
                {saving ? "Menyimpan..." : "Simpan Data RW"}
              </button>
            </div>
          </form>
        )}

        {/* FORM RT */}

        {mode === "rt" && (
          <form onSubmit={handleSubmit} className="data-wilayah-form">
            <div className="data-wilayah-form-grid">
              <FormField label="Nomor RT" required>
                <input
                  name="nomor_rt"
                  value={form.nomor_rt || ""}
                  onChange={updateForm}
                  placeholder="Contoh: 001"
                  required
                />
              </FormField>

              <FormField label="Wilayah RW">
                <input value={formatRw(selectedRw?.nomor_rw)} disabled />
              </FormField>

              <FormField label="Nama Ketua RT">
                <input
                  name="nama_ketua_rt"
                  value={form.nama_ketua_rt || ""}
                  onChange={updateForm}
                  placeholder="Masukkan nama ketua RT"
                />
              </FormField>

              <FormField label="Nomor Telepon Ketua RT">
                <input
                  name="telepon_ketua_rt"
                  value={form.telepon_ketua_rt || ""}
                  onChange={updateForm}
                  placeholder="08xxxxxxxxxx"
                />
              </FormField>

              <FormField label="Jumlah Rumah">
                <input
                  name="jumlah_rumah"
                  type="number"
                  min="0"
                  value={form.jumlah_rumah ?? 0}
                  onChange={updateForm}
                />
              </FormField>

              <FormField label="Alamat Wilayah RT" wide>
                <textarea
                  name="alamat_wilayah"
                  value={form.alamat_wilayah || ""}
                  onChange={updateForm}
                  placeholder="Masukkan alamat wilayah RT"
                  rows="2"
                />
              </FormField>

              <FormField label="Keterangan" wide>
                <textarea
                  name="keterangan"
                  value={form.keterangan || ""}
                  onChange={updateForm}
                  placeholder="Tambahkan keterangan (opsional)"
                  rows="2"
                />
              </FormField>
            </div>

            <div className="data-wilayah-modal-actions">
              <button
                type="button"
                className="data-wilayah-button data-wilayah-button-light"
                onClick={onClose}
                disabled={saving}
              >
                Batal
              </button>

              <button
                type="submit"
                className="data-wilayah-button data-wilayah-button-primary"
                disabled={saving}
              >
                {saving ? "Menyimpan..." : "Simpan Data RT"}
              </button>
            </div>
          </form>
        )}

        {/* TOMBOL TUTUP DETAIL */}

        {isDetail && (
          <div className="data-wilayah-modal-actions">
            <button
              type="button"
              className="data-wilayah-button data-wilayah-button-primary"
              onClick={onClose}
            >
              Tutup
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
