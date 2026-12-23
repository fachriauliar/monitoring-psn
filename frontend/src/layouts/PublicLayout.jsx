import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";

import {
  MapPin,
  Phone,
  Mail,
  Menu,
  X,
  ArrowRight,
  ChevronRight,
  CheckCircle2,
} from "lucide-react";

import {
  FaFacebookF,
  FaInstagram,
  FaXTwitter,
  FaLinkedinIn,
} from "react-icons/fa6";

import logoJakarta from "../assets/images/Logo-Jakarta-Selatan.png";
import "./layouts.css";

// =====================================================
// PUBLIC MENUS
// =====================================================

const publicMenus = [
  { label: "Beranda", path: "/" },
  { label: "Profil Kelurahan", path: "/profil-kelurahan" },
  { label: "Peta Sebaran", path: "/peta-sebaran" },
  { label: "Pusat Informasi", path: "/informasi" },
];

// =====================================================
// PUBLIC LAYOUT
// =====================================================

export default function PublicLayout() {
  const location = useLocation();

  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  // Menutup navigasi ketika tombol Escape ditekan.
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === "Escape") {
        closeMenu();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, []);

  // Mencegah halaman bergulir ketika navigasi mobile terbuka.
  useEffect(() => {
    if (!menuOpen) return;

    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  // Menutup navigasi ketika berpindah halaman.
  useEffect(() => {
    closeMenu();
  }, [location.pathname]);

  // Menutup navigasi mobile ketika layar kembali ke desktop.
  useEffect(() => {
    const mediaQuery = window.matchMedia("(min-width: 901px)");

    const handleResize = (event) => {
      if (event.matches) {
        closeMenu();
      }
    };

    mediaQuery.addEventListener("change", handleResize);

    return () => {
      mediaQuery.removeEventListener("change", handleResize);
    };
  }, []);

  return (
    <div className="public-layout">
      {/* =====================================================
          PUBLIC HEADER
      ===================================================== */}

      <header className="public-header">
        <div className="public-header-inner">
          {/* BRAND */}

          <Link to="/" className="public-brand" onClick={closeMenu}>
            <img src={logoJakarta} alt="Logo Jakarta Selatan" />

            <div>
              <strong>Kelurahan Srengseng Sawah</strong>

              <span>Kota Administrasi Jakarta Selatan</span>
            </div>
          </Link>

          {/* DESKTOP NAVIGATION */}

          <nav className="public-nav" aria-label="Navigasi utama">
            {publicMenus.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/"}
                className={({ isActive }) => (isActive ? "active" : "")}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* LOGIN BUTTON */}

          <Link to="/login" className="public-login-button" onClick={closeMenu}>
            Masuk
          </Link>

          {/* MOBILE MENU BUTTON */}

          <button
            type="button"
            className="public-menu-button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Tutup navigasi" : "Buka navigasi"}
            aria-expanded={menuOpen}
            aria-controls="public-mobile-nav"
          >
            {menuOpen ? <X size={23} /> : <Menu size={23} />}
          </button>
        </div>

        {/* MOBILE OVERLAY */}

        {menuOpen && (
          <div
            className="public-menu-overlay"
            onClick={closeMenu}
            aria-hidden="true"
          />
        )}

        {/* MOBILE NAVIGATION */}

        <nav
          id="public-mobile-nav"
          className={`public-mobile-nav ${menuOpen ? "open" : ""}`}
          aria-label="Navigasi mobile"
          aria-hidden={!menuOpen}
          inert={!menuOpen}
        >
          {publicMenus.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === "/"}
              onClick={closeMenu}
              className={({ isActive }) => (isActive ? "active" : "")}
            >
              {item.label}
            </NavLink>
          ))}

          <Link to="/login" className="mobile-login-link" onClick={closeMenu}>
            Masuk ke Dashboard
            <ArrowRight size={16} />
          </Link>
        </nav>
      </header>

      {/* =====================================================
          PUBLIC MAIN CONTENT
      ===================================================== */}

      <main className="public-main">
        <Outlet />
      </main>

      {/* =====================================================
          PUBLIC FOOTER
      ===================================================== */}

      <footer className="footer">

        {/* FOOTER MAIN CONTENT */}

        <div className="footer-inner">
          {/* IDENTITAS KELURAHAN */}

          <div className="footer-about">
            <Link to="/" className="footer-brand">
              <img
                src={logoJakarta}
                alt="Logo Jakarta Selatan"
                className="jakarta-logo"
              />

              <div>
                <b>Kelurahan Srengseng Sawah</b>

                <small>Kota Administrasi Jakarta Selatan</small>
              </div>
            </Link>

            <p className="footer-description">
              Sistem informasi pemantauan Pemberantasan Sarang Nyamuk (PSN) dan
              Jumantik untuk mendukung lingkungan yang bersih, sehat, dan bebas
              dari Demam Berdarah Dengue (DBD).
            </p>

            {/* MEDIA SOSIAL */}

            <div className="footer-social">
              <span className="footer-social-label">Ikuti Kami</span>

              <div className="socials">
                <a
                  href="https://facebook.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Facebook"
                >
                  <FaFacebookF />
                </a>

                <a
                  href="https://instagram.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram"
                >
                  <FaInstagram />
                </a>

                <a
                  href="https://x.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="X"
                >
                  <FaXTwitter />
                </a>

                <a
                  href="https://linkedin.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="LinkedIn"
                >
                  <FaLinkedinIn />
                </a>
              </div>
            </div>
          </div>

          {/* FOOTER NAVIGATION */}

          <div className="footer-navigation">
            <h3>Navigasi</h3>

            <div className="footer-navigation-list">
              {publicMenus.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === "/"}
                  className={({ isActive }) => (isActive ? "active" : "")}
                >
                  <ChevronRight size={14} />

                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>

          {/* INFORMASI KONTAK */}

          <div className="footer-contact">
            <h3>Informasi Kontak</h3>

            <div className="contact-item">
              <MapPin size={17} />

              <p>
                Kelurahan Srengseng Sawah, Kecamatan Jagakarsa, Kota
                Administrasi Jakarta Selatan, DKI Jakarta.
              </p>
            </div>

            <div className="contact-item">
              <Phone size={17} />

              <a href="tel:+6221XXXXXXXX">+62 21 XXXX XXXX</a>
            </div>

            <div className="contact-item">
              <Mail size={17} />

              <a href="mailto:email@kelurahan.go.id">email@kelurahan.go.id</a>
            </div>
          </div>

          {/* EDUKASI PSN */}

          <div className="footer-education">
            <h3>Cegah DBD dengan 3M Plus</h3>

            <div className="footer-education-list">
              <div className="footer-education-item">
                <CheckCircle2 size={16} />

                <p>Menguras tempat penampungan air.</p>
              </div>

              <div className="footer-education-item">
                <CheckCircle2 size={16} />

                <p>Menutup tempat penampungan air.</p>
              </div>

              <div className="footer-education-item">
                <CheckCircle2 size={16} />

                <p>Mendaur ulang barang bekas.</p>
              </div>
            </div>

            <Link to="/informasi" className="footer-education-link">
              Informasi selengkapnya
              <ArrowRight size={14} />
            </Link>
          </div>
        </div>

        {/* FOOTER COPYRIGHT */}

        <div className="copyright">
          <p>© 2026 Kelurahan Srengseng Sawah.</p>

          <span>Prototype Monitoring PSN</span>
        </div>
      </footer>
    </div>
  );
}
