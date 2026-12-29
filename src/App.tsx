// @ts-nocheck
import React, { useState, useEffect, useMemo } from "react";
import {
  LayoutDashboard,
  ClipboardList,
  Scale,
  Plus,
  Search,
  Download,
  Eye,
  Trash2,
  Menu,
  X,
  TrendingUp,
  Award,
  Beef,
  Activity,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  FilePlus2,
  Calculator,
  Edit3,
  EyeOff,
  LogOut,
  LogIn,
  UserPlus,
  ShieldCheck,
  Lock,
  Mail,
  User,
  Briefcase,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  ReferenceLine,
} from "recharts";
import { supabase } from "./supabase";

// ============================================================================
// KONSTANTA & DATA DEMO AWAL
// ============================================================================
const STORAGE_KEY = "awd_farm_cattle_data_v3";
const SESSION_STORAGE_KEY = "awd_farm_session";
const USERS_STORAGE_KEY = "awd_farm_users";

const isSupabaseConfigured = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
  (import.meta.env.VITE_SUPABASE_ANON_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
);

const DEFAULT_USERS = [
  {
    id: "user-admin",
    name: "Suryatama Widyadhana",
    email: "admin@awdfarm.id",
    password: "admin123",
    role: "Admin Kandang",
  },
  {
    id: "user-operator",
    name: "Budi Santoso",
    email: "operator@awdfarm.id",
    password: "operator123",
    role: "Operator Lapangan",
  },
];

const BREEDS = [
  "Limousin",
  "Simental",
  "Brahman",
  "Ongole (PO)",
  "Angus",
  "Pegon",
];
const STATUSES = ["Penggemukan", "Siap Panen", "Karantina"];

const BREED_COLORS = {
  Limousin: "#059669",
  Simental: "#0284c7",
  Brahman: "#7c3aed",
  "Ongole (PO)": "#d97706",
  Angus: "#334155",
  Pegon: "#e11d48",
};

const INITIAL_CATTLE_DATA = [
  {
    id: "cattle-1",
    tag: "AWD-001",
    breed: "Limousin",
    block: "Blok A-01",
    entryDate: "2026-10-01",
    initialWeight: 410,
    targetWeight: 520,
    status: "Penggemukan",
    notes: "Bakalan unggul asal Ponorogo, kondisi sehat",
    weighings: [
      {
        id: "w-101",
        date: "2026-10-01",
        weight: 410,
        notes: "Bobot awal masuk kandang",
      },
      {
        id: "w-102",
        date: "2026-11-01",
        weight: 445,
        notes: "Nafsu makan sangat baik",
      },
      {
        id: "w-103",
        date: "2026-12-01",
        weight: 482,
        notes: "Penambahan konsentrat 15%",
      },
    ],
  },
  {
    id: "cattle-2",
    tag: "AWD-002",
    breed: "Ongole (PO)",
    block: "Blok B-02",
    entryDate: "2026-10-20",
    initialWeight: 310,
    targetWeight: 430,
    status: "Penggemukan",
    notes: "Adaptasi pakan hijauan & ampas tahu",
    weighings: [
      {
        id: "w-201",
        date: "2026-10-20",
        weight: 310,
        notes: "Bobot awal masuk kandang",
      },
      {
        id: "w-202",
        date: "2026-11-20",
        weight: 334,
        notes: "Pertumbuhan cukup stabil",
      },
      {
        id: "w-203",
        date: "2026-12-20",
        weight: 360,
        notes: "Pemberian obat cacing rutin",
      },
    ],
  },
];

// ============================================================================
// HELPER & MAPPING SUPABASE
// ============================================================================
function getTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateID(dateStr) {
  if (!dateStr) return "-";
  const d = new Date(dateStr + "T00:00:00");
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function diffDays(dateA, dateB) {
  if (!dateA || !dateB) return 0;
  const [y1, m1, d1] = dateA.split("-").map(Number);
  const [y2, m2, d2] = dateB.split("-").map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

function suggestNextTag(cattleList) {
  let maxNum = 0;
  cattleList.forEach((c) => {
    const match = c.tag.match(/(\d+)$/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxNum) maxNum = num;
    }
  });
  return `AWD-${String(maxNum + 1).padStart(3, "0")}`;
}

function escapeCsvCell(val) {
  const str = String(val ?? "");
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function mapSupabaseCattleRows(ternakRows, weighingRows) {
  const logsByCattle = new Map();
  (weighingRows || []).forEach((w) => {
    const list = logsByCattle.get(w.ternak_id) || [];
    list.push({
      id: w.id,
      date: w.date,
      weight: Number(w.weight),
      notes: w.notes || "",
    });
    logsByCattle.set(w.ternak_id, list);
  });

  return (ternakRows || []).map((row) => {
    const logs = logsByCattle.get(row.id) || [];
    const initialWeight = Number(row.initial_weight ?? 0);
    const entryDate = row.entry_date || getTodayISO();
    const sortedLogs =
      logs.length > 0
        ? [...logs].sort((a, b) => a.date.localeCompare(b.date))
        : [
            {
              id: `init-${row.id}`,
              date: entryDate,
              weight: initialWeight,
              notes: row.notes || "Bobot awal masuk kandang",
            },
          ];

    return {
      id: row.id,
      tag: row.tag,
      breed: row.breed || "Limousin",
      block: row.block || "Blok A-01",
      entryDate,
      initialWeight,
      targetWeight: Number(row.target_weight ?? 500),
      status: row.status || "Penggemukan",
      notes: row.notes || "",
      weighings: sortedLogs,
    };
  });
}

function computeCattleMetrics(cow) {
  const sortedWeighings = [...(cow.weighings || [])].sort((a, b) =>
    a.date.localeCompare(b.date),
  );

  const enrichedWeighings = sortedWeighings.map((w, idx) => {
    if (idx === 0) {
      return {
        ...w,
        prevWeight: null,
        delta: null,
        daysDiff: 0,
        periodAdg: null,
      };
    }
    const prev = sortedWeighings[idx - 1];
    const daysDiff = diffDays(prev.date, w.date);
    const delta = Number(w.weight) - Number(prev.weight);
    const periodAdg = daysDiff > 0 ? delta / daysDiff : null;
    return {
      ...w,
      prevWeight: Number(prev.weight),
      delta,
      daysDiff,
      periodAdg,
    };
  });

  const latestWeighing =
    enrichedWeighings.length > 0
      ? enrichedWeighings[enrichedWeighings.length - 1]
      : null;

  const currentWeight = latestWeighing
    ? Number(latestWeighing.weight)
    : Number(cow.initialWeight);

  const lastWeighDate = latestWeighing ? latestWeighing.date : cow.entryDate;
  const weightGain = currentWeight - Number(cow.initialWeight);
  const totalDays = Math.max(0, diffDays(cow.entryDate, lastWeighDate));

  const adg =
    enrichedWeighings.length > 1 && totalDays > 0
      ? weightGain / totalDays
      : null;

  const progress =
    cow.targetWeight > 0
      ? Math.min(100, Math.round((currentWeight / cow.targetWeight) * 100))
      : 0;

  return {
    ...cow,
    weighings: enrichedWeighings,
    currentWeight,
    lastWeighDate,
    weightGain,
    totalDays,
    adg,
    progress,
  };
}

// ============================================================================
// KOMPONEN UI KECIL
// ============================================================================
function StatusBadge({ status }) {
  const styles = {
    Penggemukan: "bg-emerald-50 text-emerald-700 border-emerald-200",
    "Siap Panen": "bg-amber-50 text-amber-700 border-amber-200",
    Karantina: "bg-rose-50 text-rose-700 border-rose-200",
  };
  const dotStyles = {
    Penggemukan: "bg-emerald-500",
    "Siap Panen": "bg-amber-500",
    Karantina: "bg-rose-500",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
        styles[status] || styles.Penggemukan
      }`}
    >
      <span
        className={`w-1.5 h-1.5 rounded-full ${
          dotStyles[status] || "bg-slate-400"
        }`}
      />
      {status}
    </span>
  );
}

function AdgBadge({ adg }) {
  if (adg === null || adg === undefined) {
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-500 border border-slate-200">
        -
      </span>
    );
  }

  const cls =
    adg >= 1.0
      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
      : adg >= 0.7
        ? "bg-amber-50 text-amber-700 border-amber-200"
        : "bg-rose-50 text-rose-700 border-rose-200";

  const sign = adg >= 0 ? "+" : "";

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-semibold border ${cls}`}
    >
      <TrendingUp className="w-3 h-3" />
      {sign}
      {adg.toFixed(2)} kg/hr
    </span>
  );
}

function ModalWrapper({
  isOpen,
  onClose,
  title,
  subtitle,
  maxWidth = "max-w-lg",
  children,
}) {
  if (!isOpen) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`w-full ${maxWidth} bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden max-h-[90vh] flex flex-col`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div>
            <h3 className="text-lg font-bold text-slate-800">{title}</h3>
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
            aria-label="Tutup modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

// ============================================================================
// HALAMAN AUTENTIKASI (SUPABASE AUTH STRICT SAAT .env AKTIF)
// ============================================================================
function AuthScreen({ users, onLoginSuccess, onRegisterSuccess }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("Operator Lapangan");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setPassword("");
  };

  const fillDemoAccount = (demoEmail, demoPassword) => {
    setMode("login");
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const cleanEmail = email.trim().toLowerCase();
    const cleanPassword = password.trim();

    if (!cleanEmail || !cleanPassword) {
      setError("Email dan password wajib diisi.");
      return;
    }

    setLoading(true);
    try {
      if (mode === "login") {
        // Mode Online: wajib lewat Supabase Auth
        if (isSupabaseConfigured) {
          const { data, error: sbError } =
            await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password: cleanPassword,
            });

          if (sbError) {
            setError(
              sbError.message === "Invalid login credentials"
                ? "Email atau password salah."
                : sbError.message,
            );
            return;
          }

          if (data?.user) {
            onLoginSuccess({
              id: data.user.id,
              name:
                data.user.user_metadata?.name ||
                cleanEmail.split("@")[0] ||
                "Pengelola Kandang",
              email: data.user.email || cleanEmail,
              role: data.user.user_metadata?.role || "Admin Kandang",
              source: "supabase",
            });
            return;
          }
          setError("Gagal login ke Supabase. Coba lagi.");
          return;
        }

        // Fallback lokal hanya jika .env Supabase tidak diatur
        const matched = users.find(
          (u) =>
            u.email.toLowerCase() === cleanEmail &&
            u.password === cleanPassword,
        );
        if (!matched) {
          setError("Email atau password lokal tidak sesuai.");
          return;
        }
        onLoginSuccess({ ...matched, source: "local" });
      } else {
        const cleanName = name.trim();
        if (!cleanName) {
          setError("Nama lengkap wajib diisi.");
          return;
        }
        if (cleanPassword.length < 6) {
          setError("Password minimal terdiri dari 6 karakter.");
          return;
        }

        // Mode Online: daftar akun langsung ke Supabase Auth
        if (isSupabaseConfigured) {
          const { data, error: sbError } = await supabase.auth.signUp({
            email: cleanEmail,
            password: cleanPassword,
            options: {
              data: {
                name: cleanName,
                role: role.trim() || "Operator Lapangan",
              },
            },
          });

          if (sbError) {
            setError(sbError.message);
            return;
          }

          if (data?.user) {
            onRegisterSuccess(
              {
                id: data.user.id,
                name: cleanName,
                email: cleanEmail,
                role: role.trim() || "Operator Lapangan",
                source: "supabase",
              },
              !data.session,
            );
            return;
          }
          setError("Gagal mendaftarkan akun ke Supabase.");
          return;
        }

        // Fallback lokal hanya jika .env Supabase tidak diatur
        if (users.some((u) => u.email.toLowerCase() === cleanEmail)) {
          setError("Email tersebut sudah terdaftar. Silakan masuk (Login).");
          return;
        }

        onRegisterSuccess(
          {
            id: `user-${Date.now()}`,
            name: cleanName,
            email: cleanEmail,
            password: cleanPassword,
            role: role.trim() || "Operator Lapangan",
            source: "local",
          },
          false,
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 bg-emerald-950 text-emerald-50 p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <div className="inline-flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
                <Beef className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-xl font-extrabold tracking-wide text-white leading-tight">
                  AWD FARM
                </h1>
                <p className="text-xs font-medium text-amber-300/90">
                  Kandang Penggemukan Sapi
                </p>
              </div>
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold text-white leading-snug">
              Sistem Manajemen & Pencatatan Ternak Harian
            </h2>
            <p className="text-sm text-emerald-200/80 mt-3 leading-relaxed">
              Pantau populasi sapi, riwayat penimbangan berkala, kalkulasi ADG
              otomatis, hingga status kesiapan panen terhubung ke Supabase.
            </p>
          </div>

          <div className="relative z-10 mt-8 pt-6 border-t border-emerald-800/80 space-y-3">
            <div className="flex items-center gap-2.5 text-xs text-emerald-200">
              <ShieldCheck className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {isSupabaseConfigured
                  ? "Supabase Auth & Database aktif"
                  : "Mode lokal aktif (atur .env.local untuk Supabase)"}
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-emerald-200">
              <Activity className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Perhitungan Average Daily Gain (ADG) real-time</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-center">
          <div className="flex p-1 rounded-xl bg-slate-100 border border-slate-200/80 mb-6">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`flex-1 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === "login"
                  ? "bg-white text-emerald-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <LogIn className="w-4 h-4" />
              Masuk (Login)
            </button>
            <button
              type="button"
              onClick={() => switchMode("register")}
              className={`flex-1 py-2.5 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === "register"
                  ? "bg-white text-emerald-900 shadow-xs"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              <UserPlus className="w-4 h-4" />
              Daftar Akun
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Nama Lengkap *
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Contoh: Ahmad Fauzi"
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Jabatan / Role *
                  </label>
                  <div className="relative">
                    <Briefcase className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      <option value="Admin Kandang">Admin Kandang</option>
                      <option value="Operator Lapangan">
                        Operator Lapangan
                      </option>
                      <option value="Manajer Peternakan">
                        Manajer Peternakan
                      </option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email *
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@awdfarm.id"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Password *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan password"
                  className="w-full pl-10 pr-11 py-2.5 rounded-xl border border-slate-200 text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white font-bold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {loading
                ? "Memproses..."
                : mode === "login"
                  ? "Masuk ke Dashboard"
                  : "Daftar & Masuk"}
            </button>
          </form>

          {!isSupabaseConfigured && mode === "login" && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
                Isi Akun Demo Lokal (1 Klik)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    fillDemoAccount("admin@awdfarm.id", "admin123")
                  }
                  className="p-2.5 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 text-left cursor-pointer"
                >
                  <p className="text-xs font-bold text-emerald-900">
                    Admin Kandang
                  </p>
                  <p className="text-[11px] text-emerald-700/80 truncate">
                    admin@awdfarm.id
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    fillDemoAccount("operator@awdfarm.id", "operator123")
                  }
                  className="p-2.5 rounded-xl border border-amber-200 bg-amber-50/60 hover:bg-amber-50 text-left cursor-pointer"
                >
                  <p className="text-xs font-bold text-amber-900">
                    Operator Lapangan
                  </p>
                  <p className="text-[11px] text-amber-700/80 truncate">
                    operator@awdfarm.id
                  </p>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// KOMPONEN UTAMA APLIKASI
// ============================================================================
export default function App() {
  const [users, setUsers] = useState(() => {
    try {
      const saved = localStorage.getItem(USERS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_USERS;
  });

  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [cattle, setCattle] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return INITIAL_CATTLE_DATA;
  });

  const [syncMode, setSyncMode] = useState(
    isSupabaseConfigured ? "supabase" : "local",
  );
  const [loadingData, setLoadingData] = useState(false);

  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [newTag, setNewTag] = useState("");
  const [newBreed, setNewBreed] = useState("Limousin");
  const [newBlock, setNewBlock] = useState("Blok A-01");
  const [newEntryDate, setNewEntryDate] = useState(getTodayISO());
  const [newInitialWeight, setNewInitialWeight] = useState("");
  const [newTargetWeight, setNewTargetWeight] = useState("500");
  const [newStatus, setNewStatus] = useState("Penggemukan");
  const [newInitialNotes, setNewInitialNotes] = useState("");
  const [addError, setAddError] = useState("");

  const [selectedWeighCattleId, setSelectedWeighCattleId] = useState("");
  const [newWeighWeight, setNewWeighWeight] = useState("");
  const [weighDate, setWeighDate] = useState(getTodayISO());
  const [weighNotes, setWeighNotes] = useState("");
  const [weighError, setWeighError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("Semua");
  const [breedFilter, setBreedFilter] = useState("Semua");

  const [weighingSearch, setWeighingSearch] = useState("");
  const [weighingCowFilter, setWeighingCowFilter] = useState("Semua");

  const [detailTargetId, setDetailTargetId] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 3400);
  };

  // Sinkronisasi sesi Supabase Auth saat aplikasi dimuat & saat auth berubah
  useEffect(() => {
    if (!isSupabaseConfigured) return;

    supabase.auth.getSession().then(({ data }) => {
      const user = data?.session?.user;
      if (user) {
        setCurrentUser({
          id: user.id,
          name:
            user.user_metadata?.name ||
            user.email?.split("@")[0] ||
            "Pengelola Kandang",
          email: user.email || "",
          role: user.user_metadata?.role || "Admin Kandang",
          source: "supabase",
        });
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        const user = session?.user;
        if (user) {
          setCurrentUser({
            id: user.id,
            name:
              user.user_metadata?.name ||
              user.email?.split("@")[0] ||
              "Pengelola Kandang",
            email: user.email || "",
            role: user.user_metadata?.role || "Admin Kandang",
            source: "supabase",
          });
        } else if (_event === "SIGNED_OUT") {
          setCurrentUser(null);
        }
      },
    );

    return () => {
      listener?.subscription?.unsubscribe();
    };
  }, []);

  // Ambil data ternak & riwayat timbang dari Supabase
  const fetchFromSupabase = async () => {
    if (!isSupabaseConfigured) {
      setSyncMode("local");
      return;
    }
    setLoadingData(true);
    try {
      const [ternakRes, timbangRes] = await Promise.all([
        supabase
          .from("ternak")
          .select("*")
          .order("entry_date", { ascending: false }),
        supabase
          .from("riwayat_timbang")
          .select("*")
          .order("date", { ascending: true }),
      ]);

      if (ternakRes.error || timbangRes.error) {
        console.warn("Supabase fetch fallback ke local:", {
          ternakError: ternakRes.error?.message,
          timbangError: timbangRes.error?.message,
        });
        setSyncMode("local");
        return;
      }

      const mapped = mapSupabaseCattleRows(
        ternakRes.data || [],
        timbangRes.data || [],
      );
      setCattle(mapped);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mapped));
      setSyncMode("supabase");
    } catch {
      setSyncMode("local");
    } finally {
      setLoadingData(false);
    }
  };

  useEffect(() => {
    if (currentUser) {
      fetchFromSupabase();
    }
  }, [currentUser?.id]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cattle));
    } catch {}
  }, [cattle]);

  useEffect(() => {
    try {
      localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
    } catch {}
  }, [users]);

  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(currentUser));
      } else {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {}
  }, [currentUser]);

  useEffect(() => {
    if (!selectedWeighCattleId && cattle.length > 0) {
      setSelectedWeighCattleId(cattle[0].id);
    } else if (
      selectedWeighCattleId &&
      !cattle.some((c) => c.id === selectedWeighCattleId)
    ) {
      setSelectedWeighCattleId(cattle[0]?.id || "");
    }
  }, [cattle, selectedWeighCattleId]);

  const handleLoginSuccess = (user) => {
    setCurrentUser({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      source: user.source || "local",
    });
    setActiveTab("dashboard");
    showToast(`Selamat datang, ${user.name}!`);
  };

  const handleRegisterSuccess = (newUser, needsEmailConfirm) => {
    if (newUser.source === "local") {
      setUsers((prev) => [...prev, newUser]);
    }
    setCurrentUser({
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      source: newUser.source || "local",
    });
    setActiveTab("dashboard");
    showToast(
      needsEmailConfirm
        ? "Akun terdaftar! Cek email untuk verifikasi Supabase."
        : `Akun ${newUser.name} berhasil didaftarkan!`,
    );
  };

  const handleConfirmLogout = async () => {
    if (isSupabaseConfigured && currentUser?.source === "supabase") {
      await supabase.auth.signOut().catch(() => {});
    }
    setCurrentUser(null);
    setIsLogoutConfirmOpen(false);
    setMobileMenuOpen(false);
    showToast("Anda telah keluar dari akun.");
  };

  const enrichedCattle = useMemo(
    () => cattle.map(computeCattleMetrics),
    [cattle],
  );

  const kpi = useMemo(() => {
    const totalActive = enrichedCattle.length;
    const avgWeight =
      totalActive > 0
        ? enrichedCattle.reduce((sum, c) => sum + c.currentWeight, 0) /
          totalActive
        : 0;
    const withAdg = enrichedCattle.filter((c) => c.adg !== null);
    const avgAdg =
      withAdg.length > 0
        ? withAdg.reduce((sum, c) => sum + c.adg, 0) / withAdg.length
        : 0;
    const readyCount = enrichedCattle.filter(
      (c) => c.status === "Siap Panen",
    ).length;

    return {
      totalActive,
      avgWeight,
      avgAdg,
      readyCount,
      withAdgCount: withAdg.length,
    };
  }, [enrichedCattle]);

  const weightComparisonData = useMemo(
    () =>
      enrichedCattle.map((c) => ({
        tag: c.tag,
        "Bobot Awal": c.initialWeight,
        "Bobot Terkini": c.currentWeight,
      })),
    [enrichedCattle],
  );

  const breedDistributionData = useMemo(() => {
    const counts = {};
    enrichedCattle.forEach((c) => {
      counts[c.breed] = (counts[c.breed] || 0) + 1;
    });
    return Object.entries(counts).map(([name, value]) => ({
      name,
      value,
      color: BREED_COLORS[name] || "#64748b",
    }));
  }, [enrichedCattle]);

  const selectedWeighCow = useMemo(
    () => enrichedCattle.find((c) => c.id === selectedWeighCattleId) || null,
    [enrichedCattle, selectedWeighCattleId],
  );

  const adgPreview = useMemo(() => {
    if (!selectedWeighCow) return null;
    const wNew = parseFloat(newWeighWeight);
    const periodDays = diffDays(selectedWeighCow.lastWeighDate, weighDate);
    const totalDaysFromEntry = diffDays(selectedWeighCow.entryDate, weighDate);

    if (!weighDate) {
      return { warning: "Silakan pilih Tanggal Timbang terlebih dahulu." };
    }
    if (totalDaysFromEntry < 0) {
      return {
        warning: `Tanggal Timbang (${formatDateID(
          weighDate,
        )}) tidak boleh lebih awal dari Tanggal Masuk (${formatDateID(
          selectedWeighCow.entryDate,
        )}).`,
      };
    }
    if (periodDays <= 0) {
      return {
        warning: `Tanggal Timbang harus lebih baru dari ${formatDateID(
          selectedWeighCow.lastWeighDate,
        )}.`,
      };
    }
    if (Number.isNaN(wNew) || wNew <= 0) {
      return { periodDays, totalDaysFromEntry, waitingWeight: true };
    }

    const periodGain = wNew - selectedWeighCow.currentWeight;
    const totalGain = wNew - selectedWeighCow.initialWeight;
    const periodAdg = periodGain / periodDays;
    const totalAdg =
      totalDaysFromEntry > 0 ? totalGain / totalDaysFromEntry : periodAdg;
    const willBeReady = wNew >= selectedWeighCow.targetWeight;

    return {
      periodDays,
      totalDaysFromEntry,
      periodGain,
      totalGain,
      periodAdg,
      totalAdg,
      willBeReady,
    };
  }, [selectedWeighCow, newWeighWeight, weighDate]);

  const allWeighingLogs = useMemo(() => {
    const logs = [];
    enrichedCattle.forEach((cow) => {
      (cow.weighings || []).forEach((w, idx) => {
        logs.push({
          ...w,
          isInitial: idx === 0,
          cattleId: cow.id,
          tag: cow.tag,
          breed: cow.breed,
        });
      });
    });
    return logs.sort((a, b) => b.date.localeCompare(a.date));
  }, [enrichedCattle]);

  const filteredCattle = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedCattle.filter((c) => {
      const matchQuery =
        !q ||
        c.tag.toLowerCase().includes(q) ||
        c.breed.toLowerCase().includes(q) ||
        (c.block || "").toLowerCase().includes(q);
      const matchStatus = statusFilter === "Semua" || c.status === statusFilter;
      const matchBreed = breedFilter === "Semua" || c.breed === breedFilter;
      return matchQuery && matchStatus && matchBreed;
    });
  }, [enrichedCattle, searchQuery, statusFilter, breedFilter]);

  const filteredWeighings = useMemo(() => {
    const q = weighingSearch.trim().toLowerCase();
    return allWeighingLogs.filter((w) => {
      const matchCow =
        weighingCowFilter === "Semua" || w.cattleId === weighingCowFilter;
      const matchQuery =
        !q ||
        w.tag.toLowerCase().includes(q) ||
        w.breed.toLowerCase().includes(q) ||
        (w.notes || "").toLowerCase().includes(q);
      return matchCow && matchQuery;
    });
  }, [allWeighingLogs, weighingSearch, weighingCowFilter]);

  const detailCattle = useMemo(
    () => enrichedCattle.find((c) => c.id === detailTargetId) || null,
    [enrichedCattle, detailTargetId],
  );

  // Tambah Sapi Baru -> Supabase + State
  const handleAddCattleSubmit = async (e) => {
    e.preventDefault();
    setAddError("");

    const cleanTag = newTag.trim().toUpperCase();
    const initW = parseFloat(newInitialWeight);
    const targetW = parseFloat(newTargetWeight) || 500;

    if (!cleanTag) {
      setAddError("Nomor Tag wajib diisi.");
      return;
    }
    if (cattle.some((c) => c.tag.toUpperCase() === cleanTag)) {
      setAddError(`Nomor Tag ${cleanTag} sudah terdaftar.`);
      return;
    }
    if (Number.isNaN(initW) || initW <= 0) {
      setAddError("Bobot awal harus lebih dari 0 kg.");
      return;
    }

    const finalStatus = initW >= targetW ? "Siap Panen" : newStatus;
    const cowId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `cattle-${Date.now()}`;
    const logId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `w-${Date.now()}`;

    const newCow = {
      id: cowId,
      tag: cleanTag,
      breed: newBreed,
      block: newBlock.trim() || "Blok A-01",
      entryDate: newEntryDate,
      initialWeight: initW,
      targetWeight: targetW,
      status: finalStatus,
      notes: newInitialNotes.trim(),
      weighings: [
        {
          id: logId,
          date: newEntryDate,
          weight: initW,
          notes: newInitialNotes.trim() || "Bobot awal masuk kandang",
        },
      ],
    };

    let savedToDb = false;
    if (isSupabaseConfigured) {
      const payload = {
        id: cowId,
        tag: newCow.tag,
        breed: newCow.breed,
        block: newCow.block,
        entry_date: newCow.entryDate,
        initial_weight: newCow.initialWeight,
        target_weight: newCow.targetWeight,
        status: newCow.status,
        notes: newCow.notes,
      };
      if (currentUser?.source === "supabase" && currentUser?.id) {
        payload.user_id = currentUser.id;
      }

      const { error: insErr } = await supabase.from("ternak").insert(payload);
      if (!insErr) {
        await supabase.from("riwayat_timbang").insert({
          id: logId,
          ternak_id: cowId,
          date: newCow.entryDate,
          weight: initW,
          notes: newCow.weighings[0].notes,
        });
        savedToDb = true;
      } else {
        console.error("Supabase insert ternak gagal:", insErr.message);
      }
    }

    setCattle((prev) => [newCow, ...prev]);
    setSelectedWeighCattleId(newCow.id);
    setNewTag("");
    setNewInitialWeight("");
    setNewTargetWeight("500");
    setNewEntryDate(getTodayISO());
    setNewStatus("Penggemukan");
    setNewInitialNotes("");
    showToast(
      savedToDb
        ? `Sapi ${newCow.tag} tersimpan ke Supabase!`
        : `Sapi ${newCow.tag} tersimpan lokal (cek RLS/env Supabase).`,
    );
  };

  // Catat Penimbangan -> Supabase + State
  const handleWeighingSubmit = async (e) => {
    e.preventDefault();
    setWeighError("");

    if (!selectedWeighCow) return;
    const wNew = parseFloat(newWeighWeight);
    if (Number.isNaN(wNew) || wNew <= 0) {
      setWeighError("Bobot timbangan baru harus lebih dari 0 kg.");
      return;
    }
    if (adgPreview?.warning) {
      setWeighError(adgPreview.warning);
      return;
    }

    const reachedTarget = wNew >= selectedWeighCow.targetWeight;
    const nextStatus = reachedTarget ? "Siap Panen" : selectedWeighCow.status;
    const logId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `w-${Date.now()}`;

    const newEntry = {
      id: logId,
      date: weighDate,
      weight: wNew,
      notes:
        weighNotes.trim() ||
        `Penimbangan berkala (${adgPreview?.periodDays || 0} hari)`,
    };

    let savedToDb = false;
    if (isSupabaseConfigured) {
      const { error: wErr } = await supabase.from("riwayat_timbang").insert({
        id: logId,
        ternak_id: selectedWeighCow.id,
        date: weighDate,
        weight: wNew,
        notes: newEntry.notes,
      });
      if (!wErr) {
        await supabase
          .from("ternak")
          .update({ status: nextStatus })
          .eq("id", selectedWeighCow.id);
        savedToDb = true;
      } else {
        console.error("Supabase insert timbang gagal:", wErr.message);
      }
    }

    setCattle((prev) =>
      prev.map((cow) => {
        if (cow.id !== selectedWeighCow.id) return cow;
        const updatedWeighings = [...(cow.weighings || []), newEntry].sort(
          (a, b) => a.date.localeCompare(b.date),
        );
        return { ...cow, status: nextStatus, weighings: updatedWeighings };
      }),
    );

    setNewWeighWeight("");
    setWeighNotes("");
    showToast(
      savedToDb
        ? `Timbangan ${selectedWeighCow.tag} masuk ke Supabase!`
        : `Timbangan ${selectedWeighCow.tag} tersimpan lokal.`,
    );
  };

  // Simpan Edit Sapi (dengan cek duplikasi tag)
  const handleSaveEditCattle = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    const cleanTag = editTarget.tag.trim().toUpperCase();
    if (
      cattle.some(
        (c) => c.id !== editTarget.id && c.tag.toUpperCase() === cleanTag,
      )
    ) {
      showToast(`Tag ${cleanTag} sudah dipakai sapi lain.`);
      return;
    }

    const initW = parseFloat(editTarget.initialWeight) || 0;
    const targetW = parseFloat(editTarget.targetWeight) || 500;
    const cleanBlock = editTarget.block?.trim() || "Blok A-01";

    if (isSupabaseConfigured) {
      await supabase
        .from("ternak")
        .update({
          tag: cleanTag,
          breed: editTarget.breed,
          block: cleanBlock,
          entry_date: editTarget.entryDate,
          initial_weight: initW,
          target_weight: targetW,
          status: editTarget.status,
          notes: editTarget.notes || "",
        })
        .eq("id", editTarget.id);
    }

    setCattle((prev) =>
      prev.map((cow) => {
        if (cow.id !== editTarget.id) return cow;
        const sorted = [...(cow.weighings || [])].sort((a, b) =>
          a.date.localeCompare(b.date),
        );
        if (sorted.length > 0) {
          sorted[0] = {
            ...sorted[0],
            date: editTarget.entryDate,
            weight: initW,
          };
        }
        return {
          ...cow,
          tag: cleanTag,
          breed: editTarget.breed,
          block: cleanBlock,
          entryDate: editTarget.entryDate,
          initialWeight: initW,
          targetWeight: targetW,
          status: editTarget.status,
          notes: editTarget.notes || "",
          weighings: sorted.sort((a, b) => a.date.localeCompare(b.date)),
        };
      }),
    );

    showToast(`Data sapi ${cleanTag} diperbarui.`);
    setEditTarget(null);
  };

  const handleDeleteWeighingLog = async (cattleId, logId) => {
    if (isSupabaseConfigured) {
      await supabase.from("riwayat_timbang").delete().eq("id", logId);
    }
    setCattle((prev) =>
      prev.map((cow) => {
        if (cow.id !== cattleId) return cow;
        return {
          ...cow,
          weighings: (cow.weighings || []).filter((w) => w.id !== logId),
        };
      }),
    );
    showToast("Catatan penimbangan dihapus.");
  };

  const handleStatusChange = async (cowId, updatedStatus) => {
    if (isSupabaseConfigured) {
      await supabase
        .from("ternak")
        .update({ status: updatedStatus })
        .eq("id", cowId);
    }
    setCattle((prev) =>
      prev.map((c) => (c.id === cowId ? { ...c, status: updatedStatus } : c)),
    );
    showToast(`Status diperbarui menjadi ${updatedStatus}.`);
  };

  const handleDeleteCattle = async () => {
    if (!deleteTarget) return;
    const tag = deleteTarget.tag;
    if (isSupabaseConfigured) {
      await supabase
        .from("riwayat_timbang")
        .delete()
        .eq("ternak_id", deleteTarget.id);
      await supabase.from("ternak").delete().eq("id", deleteTarget.id);
    }
    setCattle((prev) => prev.filter((c) => c.id !== deleteTarget.id));
    if (detailTargetId === deleteTarget.id) setDetailTargetId(null);
    setDeleteTarget(null);
    showToast(`Data sapi ${tag} dihapus.`);
  };

  const handleResetDemo = () => {
    setCattle(INITIAL_CATTLE_DATA);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_CATTLE_DATA));
    setIsResetConfirmOpen(false);
    showToast("Data demo lokal dikembalikan.");
  };

  const handleExportCSV = () => {
    const headers = [
      "No. Tag",
      "Jenis / Ras",
      "Blok",
      "Tanggal Masuk",
      "Tanggal Timbang Terakhir",
      "Bobot Awal (kg)",
      "Bobot Terkini (kg)",
      "Kenaikan (kg)",
      "ADG (kg/hr)",
      "Target Panen (kg)",
      "Status",
    ];
    const rows = filteredCattle.map((c) => [
      escapeCsvCell(c.tag),
      escapeCsvCell(c.breed),
      escapeCsvCell(c.block || "-"),
      escapeCsvCell(c.entryDate),
      escapeCsvCell(c.lastWeighDate),
      c.initialWeight,
      c.currentWeight,
      c.weightGain.toFixed(1),
      c.adg !== null ? c.adg.toFixed(2) : "-",
      c.targetWeight,
      escapeCsvCell(c.status),
    ]);

    const csvContent =
      "\uFEFF" +
      [
        headers.map(escapeCsvCell).join(","),
        ...rows.map((r) => r.join(",")),
      ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `rekap-ternak-awd-farm-${getTodayISO()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("File CSV berhasil diunduh.");
  };

  const jumpToWeighing = (cowId) => {
    if (cowId) setSelectedWeighCattleId(cowId);
    setActiveTab("input");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (!currentUser) {
    return (
      <>
        <AuthScreen
          users={users}
          onLoginSuccess={handleLoginSuccess}
          onRegisterSuccess={handleRegisterSuccess}
        />
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-950 text-white text-sm font-medium shadow-xl">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toast}</span>
          </div>
        )}
      </>
    );
  }

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "input", label: "Input Data & ADG", icon: FilePlus2 },
    { id: "cattle", label: "Data Ternak", icon: ClipboardList },
    { id: "weighings", label: "Riwayat Timbangan", icon: Scale },
  ];

  const pageMeta = {
    dashboard: {
      title: "Dashboard Ringkasan",
      subtitle: "Pantau populasi aktif, bobot, ADG, dan ternak siap panen",
    },
    input: {
      title: "Input Data Awal & Hitung ADG",
      subtitle: "Catat sapi masuk dan penimbangan berkala ke Supabase",
    },
    cattle: {
      title: "Daftar Populasi Ternak",
      subtitle: "Kelola populasi, filter, grafik, dan ekspor CSV",
    },
    weighings: {
      title: "Riwayat Timbangan",
      subtitle: "Log kronologis penimbangan dan ADG",
    },
  };

  const avgAdgColorClass =
    kpi.avgAdg >= 1.0
      ? "text-emerald-600"
      : kpi.avgAdg >= 0.7
        ? "text-amber-600"
        : "text-rose-600";

  const avgAdgBgClass =
    kpi.avgAdg >= 1.0
      ? "bg-emerald-50 text-emerald-600"
      : kpi.avgAdg >= 0.7
        ? "bg-amber-50 text-amber-600"
        : "bg-rose-50 text-rose-600";

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800 flex flex-col lg:flex-row font-sans">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-emerald-950 text-emerald-50 flex flex-col transition-transform ${
          mobileMenuOpen
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0"
        }`}
      >
        <div className="px-5 py-5 border-b border-emerald-900/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
              <Beef className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-extrabold text-white tracking-wide text-base">
                AWD FARM
              </h1>
              <p className="text-[11px] text-emerald-300/80">
                Manajemen Kandang
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-emerald-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer ${
                  isActive
                    ? "bg-emerald-800/90 text-white border border-emerald-700/80"
                    : "text-emerald-200/80 hover:bg-emerald-900/70 hover:text-white"
                }`}
              >
                <Icon className="w-5 h-5 text-emerald-300" />
                <span>{item.label}</span>
                {item.id === "cattle" && (
                  <span className="ml-auto text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-900 text-emerald-200">
                    {kpi.totalActive}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-emerald-900/80 space-y-2.5">
          <div className="p-3 rounded-xl bg-emerald-900/60 border border-emerald-800/80 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-400/20 text-amber-300 font-bold text-xs flex items-center justify-center shrink-0">
              {getInitials(currentUser.name)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-white truncate">
                {currentUser.name}
              </p>
              <p className="text-[11px] text-emerald-300/80 truncate">
                {currentUser.role}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsLogoutConfirmOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-200 bg-rose-950/50 hover:bg-rose-600 hover:text-white border border-rose-800/70 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar (Logout)
          </button>

          <button
            type="button"
            onClick={() => setIsResetConfirmOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-200 hover:bg-emerald-800/80 border border-emerald-800 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Data Demo
          </button>

          <p className="text-[10px] text-center text-emerald-400/70">
            {loadingData
              ? "Menyinkronkan Supabase..."
              : syncMode === "supabase"
                ? "v1.0.0 • Supabase Connected"
                : "v1.0.0 • Local Fallback"}
          </p>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-slate-200"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                  {pageMeta[activeTab].title}
                </h2>
                <p className="text-xs text-slate-500 hidden sm:block truncate">
                  {pageMeta[activeTab].subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("input");
                  if (!newTag) setNewTag(suggestNextTag(cattle));
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Sapi</span>
              </button>
              <button
                type="button"
                onClick={() => jumpToWeighing(selectedWeighCattleId)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs sm:text-sm font-semibold cursor-pointer"
              >
                <Scale className="w-4 h-4" />
                <span>Catat Timbangan</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {activeTab === "dashboard" && (
            <>
              <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase">
                      Total Populasi Aktif
                    </span>
                    <Beef className="w-5 h-5 text-emerald-600" />
                  </div>
                  <p className="text-3xl font-bold text-slate-900 mt-3">
                    {kpi.totalActive}{" "}
                    <span className="text-sm font-normal">ekor</span>
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase">
                      Rata-rata Bobot Terkini
                    </span>
                    <Scale className="w-5 h-5 text-sky-600" />
                  </div>
                  <p className="text-3xl font-bold text-slate-900 mt-3">
                    {kpi.avgWeight.toFixed(1)}{" "}
                    <span className="text-sm font-normal">kg</span>
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 uppercase">
                      Rata-rata ADG
                    </span>
                    <div className={`p-2 rounded-lg ${avgAdgBgClass}`}>
                      <Activity className="w-4 h-4" />
                    </div>
                  </div>
                  <p className={`text-3xl font-bold mt-3 ${avgAdgColorClass}`}>
                    {kpi.withAdgCount > 0 ? kpi.avgAdg.toFixed(2) : "0.00"}{" "}
                    <span className="text-sm font-normal text-slate-500">
                      kg/hr
                    </span>
                  </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-amber-200/80">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-amber-700 uppercase">
                      Siap Panen
                    </span>
                    <Award className="w-5 h-5 text-amber-600" />
                  </div>
                  <p className="text-3xl font-bold text-amber-600 mt-3">
                    {kpi.readyCount}{" "}
                    <span className="text-sm font-normal">ekor</span>
                  </p>
                </div>
              </section>

              <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-white rounded-2xl p-5 border border-slate-200/80">
                  <h3 className="font-bold text-slate-800 text-base mb-4">
                    Perbandingan Bobot Awal vs Terkini
                  </h3>
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weightComparisonData}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="tag" />
                        <YAxis unit=" kg" />
                        <Tooltip />
                        <Legend />
                        <Bar
                          dataKey="Bobot Awal"
                          fill="#cbd5e1"
                          radius={[6, 6, 0, 0]}
                        />
                        <Bar
                          dataKey="Bobot Terkini"
                          fill="#059669"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80">
                  <h3 className="font-bold text-slate-800 text-base mb-2">
                    Distribusi Ras
                  </h3>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={breedDistributionData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={45}
                          outerRadius={72}
                        >
                          {breedDistributionData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            </>
          )}

          {activeTab === "input" && (
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              <div className="bg-white rounded-2xl border-2 border-amber-200/80 overflow-hidden">
                <div className="px-6 py-4 bg-amber-50/70 border-b border-amber-100">
                  <h3 className="text-base font-bold text-slate-900">
                    Input Data Awal Sapi
                  </h3>
                </div>
                <form
                  onSubmit={handleAddCattleSubmit}
                  className="p-6 space-y-4"
                >
                  {addError && (
                    <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">
                      {addError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Nomor Tag *
                      </label>
                      <input
                        type="text"
                        value={newTag}
                        onChange={(e) => setNewTag(e.target.value)}
                        placeholder={suggestNextTag(cattle)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Ras / Jenis *
                      </label>
                      <select
                        value={newBreed}
                        onChange={(e) => setNewBreed(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                      >
                        {BREEDS.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Bobot Awal (kg) *
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={newInitialWeight}
                        onChange={(e) => setNewInitialWeight(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Target Panen (kg) *
                      </label>
                      <input
                        type="number"
                        value={newTargetWeight}
                        onChange={(e) => setNewTargetWeight(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Tanggal Masuk *
                      </label>
                      <input
                        type="date"
                        value={newEntryDate}
                        onChange={(e) => setNewEntryDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Blok
                      </label>
                      <input
                        type="text"
                        value={newBlock}
                        onChange={(e) => setNewBlock(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Status Awal
                    </label>
                    <select
                      value={newStatus}
                      onChange={(e) => setNewStatus(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Catatan
                    </label>
                    <input
                      type="text"
                      value={newInitialNotes}
                      onChange={(e) => setNewInitialNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-3 rounded-xl bg-emerald-950 text-amber-300 font-bold text-sm cursor-pointer"
                  >
                    Simpan Data Sapi Awal
                  </button>
                </form>
              </div>

              <div className="bg-white rounded-2xl border-2 border-emerald-200/90 overflow-hidden">
                <div className="px-6 py-4 bg-emerald-50/70 border-b border-emerald-100">
                  <h3 className="text-base font-bold text-slate-900">
                    Catat Penimbangan & Hitung ADG
                  </h3>
                </div>
                <form onSubmit={handleWeighingSubmit} className="p-6 space-y-4">
                  {weighError && (
                    <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs">
                      {weighError}
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Pilih Sapi *
                    </label>
                    <select
                      value={selectedWeighCattleId}
                      onChange={(e) => setSelectedWeighCattleId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white"
                    >
                      {enrichedCattle.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.tag} ({c.breed}) — {c.currentWeight} kg
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Bobot Terbaru (kg) *
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        value={newWeighWeight}
                        onChange={(e) => setNewWeighWeight(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold mb-1">
                        Tanggal Timbang *
                      </label>
                      <input
                        type="date"
                        value={weighDate}
                        onChange={(e) => setWeighDate(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      Catatan
                    </label>
                    <input
                      type="text"
                      value={weighNotes}
                      onChange={(e) => setWeighNotes(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                    <div className="flex items-center gap-1.5 font-bold text-slate-700">
                      <Calculator className="w-4 h-4 text-emerald-600" />
                      <span>Preview ADG</span>
                    </div>
                    {adgPreview?.warning ? (
                      <p className="text-amber-700">{adgPreview.warning}</p>
                    ) : adgPreview && !adgPreview.waitingWeight ? (
                      <>
                        <p>Selisih hari: {adgPreview.periodDays} hari</p>
                        <p>
                          ADG periode: {adgPreview.periodAdg.toFixed(2)} kg/hr
                        </p>
                      </>
                    ) : (
                      <p className="text-slate-400">
                        Isi bobot terbaru untuk menghitung ADG.
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={Boolean(adgPreview?.warning)}
                    className="w-full py-3 rounded-xl bg-emerald-700 text-white font-bold text-sm cursor-pointer"
                  >
                    Simpan & Hitung ADG
                  </button>
                </form>
              </div>
            </section>
          )}

          {activeTab === "cattle" && (
            <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari tag, ras, blok..."
                      className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="Semua">Semua Status</option>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <select
                    value={breedFilter}
                    onChange={(e) => setBreedFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="Semua">Semua Ras</option>
                    {BREEDS.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-600" />
                  Export CSV
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
                      <th className="py-3 px-4">Tag & Ras</th>
                      <th className="py-3 px-4">Tanggal Masuk</th>
                      <th className="py-3 px-4">Bobot Awal</th>
                      <th className="py-3 px-4">Bobot Terkini</th>
                      <th className="py-3 px-4">ADG</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCattle.map((cow) => (
                      <tr key={cow.id}>
                        <td className="py-3 px-4 font-bold text-emerald-700">
                          {cow.tag}{" "}
                          <span className="font-normal text-slate-500">
                            ({cow.breed})
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          {formatDateID(cow.entryDate)}
                        </td>
                        <td className="py-3 px-4">{cow.initialWeight} kg</td>
                        <td className="py-3 px-4 font-bold">
                          {cow.currentWeight} kg
                        </td>
                        <td className="py-3 px-4">
                          <AdgBadge adg={cow.adg} />
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={cow.status}
                            onChange={(e) =>
                              handleStatusChange(cow.id, e.target.value)
                            }
                            className="text-xs font-semibold px-2.5 py-1 rounded-full border bg-white"
                          >
                            {STATUSES.map((s) => (
                              <option key={s} value={s}>
                                {s}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right space-x-1">
                          <button
                            type="button"
                            onClick={() => setDetailTargetId(cow.id)}
                            className="p-1.5 rounded-lg border border-slate-200 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditTarget({ ...cow })}
                            className="p-1.5 rounded-lg border border-slate-200 cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(cow)}
                            className="p-1.5 rounded-lg border border-slate-200 text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {activeTab === "weighings" && (
            <section className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-wrap gap-3">
                <input
                  type="text"
                  value={weighingSearch}
                  onChange={(e) => setWeighingSearch(e.target.value)}
                  placeholder="Cari tag / catatan..."
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
                <select
                  value={weighingCowFilter}
                  onChange={(e) => setWeighingCowFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                >
                  <option value="Semua">Semua Sapi</option>
                  {enrichedCattle.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.tag}
                    </option>
                  ))}
                </select>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b text-xs text-slate-500 uppercase">
                      <th className="py-3 px-4">Tanggal</th>
                      <th className="py-3 px-4">Tag</th>
                      <th className="py-3 px-4">Bobot</th>
                      <th className="py-3 px-4">ADG Periode</th>
                      <th className="py-3 px-4">Catatan</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWeighings.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4">{formatDateID(log.date)}</td>
                        <td className="py-3 px-4 font-bold">{log.tag}</td>
                        <td className="py-3 px-4">{log.weight} kg</td>
                        <td className="py-3 px-4">
                          <AdgBadge adg={log.periodAdg} />
                        </td>
                        <td className="py-3 px-4">{log.notes}</td>
                        <td className="py-3 px-4 text-right">
                          {!log.isInitial ? (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteWeighingLog(log.cattleId, log.id)
                              }
                              className="p-1.5 text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">Awal</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </main>
      </div>

      {/* MODAL DETAIL */}
      <ModalWrapper
        isOpen={Boolean(detailCattle)}
        onClose={() => setDetailTargetId(null)}
        title={`Detail — ${detailCattle?.tag || ""}`}
        maxWidth="max-w-2xl"
      >
        {detailCattle && (
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={detailCattle.weighings.map((w, i) => ({
                  label: i === 0 ? "Awal" : formatDateID(w.date),
                  bobot: w.weight,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis domain={["dataMin - 20", "dataMax + 25"]} />
                <Tooltip />
                <ReferenceLine
                  y={detailCattle.targetWeight}
                  stroke="#d97706"
                  strokeDasharray="4 4"
                />
                <Line
                  type="monotone"
                  dataKey="bobot"
                  stroke="#059669"
                  strokeWidth={3}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </ModalWrapper>

      {/* MODAL EDIT */}
      <ModalWrapper
        isOpen={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit — ${editTarget?.tag || ""}`}
      >
        {editTarget && (
          <form onSubmit={handleSaveEditCattle} className="space-y-3">
            <input
              type="text"
              value={editTarget.tag}
              onChange={(e) =>
                setEditTarget({ ...editTarget, tag: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl border text-sm"
              required
            />
            <input
              type="number"
              value={editTarget.targetWeight}
              onChange={(e) =>
                setEditTarget({ ...editTarget, targetWeight: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl border text-sm"
              required
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </form>
        )}
      </ModalWrapper>

      {/* MODAL HAPUS */}
      <ModalWrapper
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Konfirmasi Hapus"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-600 mb-4">
          Hapus data sapi <strong>{deleteTarget?.tag}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleDeleteCattle}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm cursor-pointer"
          >
            Hapus
          </button>
        </div>
      </ModalWrapper>

      {/* MODAL RESET */}
      <ModalWrapper
        isOpen={isResetConfirmOpen}
        onClose={() => setIsResetConfirmOpen(false)}
        title="Reset Data Demo"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-600 mb-4">
          Kembalikan data lokal ke kondisi demo awal?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsResetConfirmOpen(false)}
            className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm cursor-pointer"
          >
            Reset
          </button>
        </div>
      </ModalWrapper>

      {/* MODAL LOGOUT */}
      <ModalWrapper
        isOpen={isLogoutConfirmOpen}
        onClose={() => setIsLogoutConfirmOpen(false)}
        title="Konfirmasi Keluar"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-600 mb-4">
          Keluar dari akun <strong>{currentUser.name}</strong>?
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setIsLogoutConfirmOpen(false)}
            className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleConfirmLogout}
            className="px-4 py-2 rounded-xl bg-rose-600 text-white text-sm cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </ModalWrapper>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-950 text-white text-sm font-medium shadow-xl">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
