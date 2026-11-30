import React, { useState, useEffect, useRef } from 'react';
import { 
  FileText, Send, AlertCircle, CheckCircle2, 
  Loader2, ListChecks, ChevronDown, ClipboardList, Sparkles
} from 'lucide-react';
import SideBar from './SideBar';

const taskCategories = ['Toutes', 'Analyse', 'Documents', 'Travaux', 'Controle', 'Autres'];

const getTaskCategory = (task) => {
  const text = `${task.name || ''} ${task.notes || ''}`.toLowerCase();
  if (text.includes('analyse') || text.includes('analysis') || text.includes('etude') || text.includes('study')) return 'Analyse';
  if (text.includes('document') || text.includes('rapport') || text.includes('report') || text.includes('plan')) return 'Documents';
  if (text.includes('controle') || text.includes('contrôle') || text.includes('check') || text.includes('inspection')) return 'Controle';
  if (text.includes('travaux') || text.includes('work') || text.includes('chantier') || text.includes('construction')) return 'Travaux';
  return 'Autres';
};

const statusLabels = {
  not_started: 'Non demarree',
  in_progress: 'En cours',
  done: 'Terminee',
  delayed: 'En retard',
};

const DailyReports = () => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });
  
  const fileInputRef = useRef(null); // Pour déclencher l'input file caché

  const [formData, setFormData] = useState({
    project_id: '',
    work_done: '',
    issues: '',
    weather: 'Sunny',
    manpower: ''
  });

  const fetchProjects = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/projects`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });
      const data = await response.json();
      setProjects(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Erreur chargement projets:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  // --- LOGIQUE D'IMPORTATION MS PROJECT ---
  const handleImportMSProject = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setImporting(true);
    setMessage({ type: '', text: '' });

    const data = new FormData();
    data.append('mppFile', file); // 'mppFile' doit correspondre à upload.single('mppFile') côté backend

    try {
      // Dans handleImportMSProject
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/import-mpp`, { //
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}` // Indispensable car la route est protégée
        },
        body: data
      });

      const result = await response.json();

      if (response.ok) {
        setMessage({ type: 'success', text: `Importation réussie : ${result.count} tâches ajoutées.` });
        fetchProjects(); // Rafraîchir la liste des projets
      } else {
        throw new Error(result.message || "Erreur lors de l'importation");
      }
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = ""; // Reset de l'input
    }
  };



  const envoyerRapport = async () => {
  try {
    const res = await fetch(`${import.meta.env.VITE_API_URL}/api/envoyer-rapport`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        emailChefProjet: 'chef@example.com', // ou depuis un state/formulaire
        rapportTexte: rapportGenere, // le texte généré par Gemini
        nomProjet: nomDuProjet,
      }),
    });
    const data = await res.json();
    if (data.success) {
      alert('Rapport envoyé avec succès !');
    } else {
      alert('Erreur lors de l\'envoi');
    }
  } catch (error) {
    console.error(error);
    alert('Erreur de connexion au serveur');
  }
};



  // Envoie les notes brutes actuellement dans "Realised work" à l'IA, qui
  // renvoie un paragraphe de rapport rédigé. On remplace le contenu du
  // textarea par ce texte — l'utilisateur peut encore le relire/modifier
  // avant l'envoi final, qui reste un geste séparé (bouton "Envoyer").
  const handleGenerateAI = async () => {
    if (!formData.project_id) {
      setMessage({ type: 'error', text: "Sélectionnez d'abord un projet." });
      return;
    }
    if (!formData.work_done.trim()) {
      setMessage({ type: 'error', text: "Écrivez quelques notes rapides avant de générer le rapport." });
      return;
    }

    setGenerating(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/reports/generate-ai`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          project_id: formData.project_id,
          notes: formData.work_done,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erreur lors de la génération du rapport.");

      setFormData((prev) => ({ ...prev, work_done: result.report }));
      setMessage({ type: 'success', text: "Rapport généré — relisez-le avant l'envoi." });
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/reports/add`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${localStorage.getItem('token')}`,
        },
        body: JSON.stringify({
          project_id: formData.project_id,
          content: formData.work_done,
          tasks: [],
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Erreur lors de l'envoi du rapport.");

      setMessage({ type: 'success', text: 'Rapport envoyé avec succès !' });
      setFormData((prev) => ({ ...prev, work_done: '' }));
    } catch (err) {
      setMessage({ type: 'error', text: err.message });
    } finally {
      setSubmitting(false);
    }
  };




 return (
  <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#f3f4f6' }}>
    <SideBar />

    {/* Scrollable right side */}
    <div style={{ flex: 1, overflowY: 'auto', padding: '36px 40px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>

      {/* Alert */}
      {message.text && (
        <div className={`mb-6 p-4 rounded-2xl flex items-center gap-3 text-sm font-medium
          ${message.type === "success"
            ? "bg-blue-50 text-blue-900 border border-blue-200"
            : "bg-red-50 text-red-700 border border-red-100"}`}>
          {message.type === "success"
            ? <CheckCircle2 className="w-5 h-5 text-blue-700" />
            : <AlertCircle className="w-5 h-5" />}
          <p>{message.text}</p>
        </div>
      )}

      {/* Card — constrained width, not full page */}
      <div
        className="bg-white rounded-2xl p-6 border"
        style={{
          maxWidth: 720,
          borderColor: "#b5d4f4",
          boxShadow: "0 2px 12px rgba(29,55,200,0.06)"
        }}
      >
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-7 pb-6 border-b border-blue-100">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl" style={{ background: "#1d37c8" }}>
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-xl font-bold" style={{ color: "#042c53" }}>Rapport</h2>
              <p className="text-sm mt-0.5" style={{ color: "#378add" }}>
                Gérez vos projets ou importez un fichier MPP
              </p>
            </div>
          </div>

          <div>
            <input
              type="file"
              accept=".mpp"
              ref={fileInputRef}
              onChange={handleImportMSProject}
              className="hidden"
            />
            
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-5">

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wide" style={{ color: "#1d37c8" }}>
              Concerned project
            </label>
            {loading ? (
              <div className="flex items-center gap-2 text-sm p-4 rounded-xl border border-dashed border-blue-200 bg-blue-50 text-blue-400">
                <Loader2 className="w-4 h-4 animate-spin" /> Mise à jour de la liste...
              </div>
            ) : (
              <select
                required
                value={formData.project_id}
                onChange={e => setFormData({ ...formData, project_id: e.target.value })}
                className="w-full p-4 rounded-xl text-sm font-medium outline-none transition-all"
                style={{
                  background: "#e6f1fb",
                  border: "1.5px solid #b5d4f4",
                  color: formData.project_id ? "#042c53" : "#9ca3af",
                }}
                onFocus={e => e.target.style.borderColor = "#1d37c8"}
                onBlur={e => e.target.style.borderColor = "#b5d4f4"}
              >
                <option value="" style={{ color: "#9ca3af" }}>Select an active project</option>
                {projects.map(proj => (
                  <option key={proj.id} value={proj.id} style={{ color: "#374151" }}>🏗️ {proj.name}</option>
                ))}
              </select>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wide" style={{ color: "#1d37c8" }}>
                Realised work
              </label>
              <button
                type="button"
                onClick={handleGenerateAI}
                disabled={generating || !formData.project_id || !formData.work_done.trim()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                style={{
                  background: generating ? "#e6f1fb" : "#f0e6fb",
                  color: generating ? "#85b7eb" : "#7c3aed",
                  border: `1px solid ${generating ? "#b5d4f4" : "#ddd6fe"}`,
                  cursor: generating || !formData.project_id || !formData.work_done.trim() ? "not-allowed" : "pointer",
                  opacity: !formData.project_id || !formData.work_done.trim() ? 0.6 : 1,
                }}
                title="Transforme vos notes rapides en rapport rédigé"
              >
                {generating
                  ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Génération...</>
                  : <><Sparkles className="w-3.5 h-3.5" /> Générer avec l'IA</>}
              </button>
            </div>
            <textarea
              required
              rows={4}
              value={formData.work_done}
              onChange={e => setFormData({ ...formData, work_done: e.target.value })}
              placeholder="Notez rapidement ce qui a été fait aujourd'hui, puis cliquez sur « Générer avec l'IA » pour en faire un rapport rédigé..."
              className="w-full p-4 rounded-xl text-sm outline-none transition-all resize-none"
              style={{
                background: "#e6f1fb",
                border: "1.5px solid #b5d4f4",
                color: "#042c53",
              }}
              onFocus={e => e.target.style.borderColor = "#1d37c8"}
              onBlur={e => e.target.style.borderColor = "#b5d4f4"}
            />
          </div>

          <button
            type="submit"
            disabled={submitting || !formData.project_id}
            className="w-full py-4 rounded-xl font-bold text-base flex items-center justify-center gap-2 transition-all text-white"
            style={{ background: submitting || !formData.project_id ? "#85b7eb" : "#1d37c8" }}
          >
            {submitting
              ? <Loader2 className="w-5 h-5 animate-spin" />
              : <><Send onClick={envoyerRapport} className="w-5 h-5" /> Envoyer le rapport</>}
          </button>
        </form>
      </div>
    </div>
  </div>
);
};
export default DailyReports;