import { useCallback, useEffect, useMemo, useState } from "react";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { apiRequest } from "./lib/api";

const PRIORITIES = ["Baja", "Media", "Alta"];
const STATUSES = ["Pendiente", "En progreso", "Hecho"];

const EMPTY_FORM = {
  title: "",
  subject: "",
  priority: "Media",
  status: "Pendiente",
  dueDate: "",
  notes: "",
};

function AuthScreen() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (mode === "login") {
        await login({ email, password });
      } else {
        await register({ username, email, password });
      }
    } catch (err) {
      setError(err.message || "No se pudo completar la operación");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main style={{ maxWidth: 420, margin: "48px auto", fontFamily: "system-ui, sans-serif" }}>
      <h1>Agenda U</h1>
      <p>
        {mode === "login"
          ? "Inicia sesión para gestionar tus notas rápidas y actividades por materia."
          : "Crea tu cuenta (contraseña de al menos 12 caracteres)."}
      </p>

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError("");
          }}
        >
          Iniciar sesión
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setError("");
          }}
        >
          Registrarse
        </button>
      </div>

      <form onSubmit={handleSubmit} style={{ display: "grid", gap: 12 }}>
        {mode === "register" && (
          <label style={{ display: "grid", gap: 4 }}>
            Usuario
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
              minLength={3}
              maxLength={30}
            />
          </label>
        )}

        <label style={{ display: "grid", gap: 4 }}>
          Correo electrónico
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        <label style={{ display: "grid", gap: 4 }}>
          Contraseña
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={mode === "register" ? 12 : 1}
          />
        </label>

        {error && <p style={{ color: "#b91c1c", margin: 0 }}>{error}</p>}

        <button type="submit" disabled={submitting}>
          {submitting
            ? "Procesando..."
            : mode === "login"
              ? "Entrar"
              : "Crear cuenta"}
        </button>
      </form>
    </main>
  );
}

function AgendaWorkspace() {
  const { user, logout } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState("");

  // Filtros
  const [filterSubject, setFilterSubject] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterPriority, setFilterPriority] = useState("");

  // Formulario (crear / editar)
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const subjectMap = useMemo(() => {
    const map = new Map();
    for (const s of subjects) {
      map.set(s.code, s.name);
    }
    return map;
  }, [subjects]);

  const loadWorkspace = useCallback(async () => {
    setLoadingData(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (filterSubject) params.set("subject", filterSubject);
      if (filterStatus) params.set("status", filterStatus);
      if (filterPriority) params.set("priority", filterPriority);

      const queryStr = params.toString();
      const activitiesUrl = queryStr ? `/api/activities?${queryStr}` : "/api/activities";

      const [subjRes, actRes] = await Promise.all([
        apiRequest("/api/subjects"),
        apiRequest(activitiesUrl),
      ]);

      const listSubjects = subjRes?.subjects || [];
      setSubjects(listSubjects);
      setActivities(actRes?.activities || []);

      setForm((prev) => ({
        ...prev,
        subject: prev.subject || listSubjects[0]?.code || "general",
      }));
    } catch (err) {
      setError(err.message || "Error cargando datos de la agenda");
    } finally {
      setLoadingData(false);
    }
  }, [filterSubject, filterStatus, filterPriority]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  function resetForm() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      subject: subjects[0]?.code || "general",
    });
  }

  function startEdit(item) {
    setEditingId(item.id);
    setForm({
      title: item.title,
      subject: item.subject,
      priority: item.priority,
      status: item.status,
      dueDate: item.dueDate || "",
      notes: item.notes || "",
    });
  }

  async function handleSaveActivity(e) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const payload = {
      title: form.title.trim(),
      subject: form.subject || "general",
      priority: form.priority,
      status: form.status,
      dueDate: form.dueDate || null,
      notes: form.notes.trim(),
    };

    try {
      if (editingId) {
        await apiRequest(`/api/activities/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest("/api/activities", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      resetForm();
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "No se pudo guardar la actividad");
    } finally {
      setSaving(false);
    }
  }

  async function handleQuickStatus(item, nextStatus) {
    setError("");
    try {
      await apiRequest(`/api/activities/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "No se pudo actualizar el estado");
    }
  }

  async function handleDelete(item) {
    setError("");
    try {
      await apiRequest(`/api/activities/${item.id}`, {
        method: "DELETE",
      });
      if (editingId === item.id) {
        resetForm();
      }
      await loadWorkspace();
    } catch (err) {
      setError(err.message || "No se pudo eliminar la actividad");
    }
  }

  return (
    <main style={{ maxWidth: 880, margin: "32px auto", padding: "0 16px", fontFamily: "system-ui, sans-serif" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div>
          <h1 style={{ margin: 0 }}>Agenda U</h1>
          <p style={{ margin: "4px 0 0", color: "#4b5563" }}>
            Sesión activa: <strong>{user.username}</strong> ({user.email})
          </p>
        </div>
        <button type="button" onClick={logout}>
          Cerrar sesión
        </button>
      </header>

      <hr style={{ margin: "20px 0" }} />

      {error && (
        <p style={{ color: "#b91c1c", background: "#fef2f2", padding: 10, borderRadius: 6 }}>
          {error}
        </p>
      )}

      {/* Formulario de creación / edición */}
      <section style={{ marginBottom: 28, padding: 16, border: "1px solid #d1d5db", borderRadius: 8 }}>
        <h2 style={{ marginTop: 0 }}>
          {editingId ? "Editar actividad / nota" : "Nueva actividad o nota rápida"}
        </h2>

        <form onSubmit={handleSaveActivity} style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            <label style={{ display: "grid", gap: 4 }}>
              Título *
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ej. Guía de ejercicios o avance de laboratorio"
                required
                maxLength={140}
              />
            </label>

            <label style={{ display: "grid", gap: 4 }}>
              Materia *
              <select
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
              >
                {subjects.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: "grid", gap: 4 }}>
              Prioridad
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: "grid", gap: 4 }}>
              Estado
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                {STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label style={{ display: "grid", gap: 4 }}>
              Fecha límite
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </label>
          </div>

          <label style={{ display: "grid", gap: 4 }}>
            Notas rápidas / detalles
            <textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Anota recordatorios, enlaces, criterios o puntos clave..."
              maxLength={1000}
            />
          </label>

          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" disabled={saving}>
              {saving
                ? "Guardando..."
                : editingId
                  ? "Guardar cambios"
                  : "Agregar actividad"}
            </button>
            {editingId && (
              <button type="button" onClick={resetForm}>
                Cancelar edición
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Filtros y listado */}
      <section>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14 }}>
          <h2 style={{ margin: 0 }}>Mis actividades ({activities.length})</h2>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <select value={filterSubject} onChange={(e) => setFilterSubject(e.target.value)}>
              <option value="">Todas las materias</option>
              {subjects.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.name}
                </option>
              ))}
            </select>

            <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
              <option value="">Todos los estados</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)}>
              <option value="">Todas las prioridades</option>
              {PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loadingData ? (
          <p>Cargando actividades...</p>
        ) : activities.length === 0 ? (
          <p style={{ color: "#6b7280" }}>No hay actividades que coincidan con el filtro actual.</p>
        ) : (
          <div style={{ display: "grid", gap: 12 }}>
            {activities.map((item) => (
              <article
                key={item.id}
                style={{
                  padding: 14,
                  border: "1px solid #e5e7eb",
                  borderRadius: 8,
                  display: "grid",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
                  <div>
                    <h3 style={{ margin: 0 }}>{item.title}</h3>
                    <small style={{ color: "#4b5563" }}>
                      Materia: <strong>{subjectMap.get(item.subject) || item.subject}</strong> · Prioridad:{" "}
                      <strong>{item.priority}</strong>
                      {item.dueDate ? ` · Vence: ${item.dueDate}` : ""}
                    </small>
                  </div>

                  <select
                    value={item.status}
                    onChange={(e) => handleQuickStatus(item, e.target.value)}
                    aria-label={`Estado de ${item.title}`}
                  >
                    {STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                {item.notes && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{item.notes}</p>}

                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" onClick={() => startEdit(item)}>
                    Editar
                  </button>
                  <button type="button" onClick={() => handleDelete(item)}>
                    Eliminar
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

function RootView() {
  const { user, loading } = useAuth();
  if (loading) {
    return <p style={{ padding: 24, fontFamily: "system-ui, sans-serif" }}>Verificando sesión...</p>;
  }
  return user ? <AgendaWorkspace /> : <AuthScreen />;
}

export default function App() {
  return (
    <AuthProvider>
      <RootView />
    </AuthProvider>
  );
}