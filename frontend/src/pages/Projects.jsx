import {
  Briefcase, Calendar, MapPin, RefreshCw,
  Search, Clock, Plus, FileSpreadsheet,
  FolderOpen, Building2, ChevronDown, Trash2
} from 'lucide-react';
import { useEffect, useState, useRef } from 'react';
import SideBar from '../components/SideBar';
import { NewProject } from '../components/newProject';
import ProjectDetails from '../components/ProjectDetails';
import ImportModal from '../components/ImportModal';

const Projects = () => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedProjectId, setSelectedProjectId] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [deletingProjectId, setDeletingProjectId] = useState(null);

  const getUserRole = () => {
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      if (user?.role) return user.role;
    } catch {}
    try {
      const token = localStorage.getItem('token');
      return token ? JSON.parse(atob(token.split('.')[1]))?.role : '';
    } catch {
      return '';
    }
  };

  const isAdmin = () => String(getUserRole() || '').toLowerCase().includes('admin');

  const handleDeleteProject = async (project) => {
    if (!window.confirm(`Supprimer définitivement le projet « ${project.name} » ? Cette action est irréversible.`)) return;

    setActionError(null);
    setDeletingProjectId(project.id);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects/${project.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || 'Erreur lors de la suppression du projet.');
      setProjects((previous) => previous.filter((item) => item.id !== project.id));
      if (selectedProjectId === project.id) setSelectedProjectId(null);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDeletingProjectId(null);
    }
  };

  // Modal states
  const [modalManual, setModalManual] = useState(false);
  // Import unifié : null = fermé, 'excel' ou 'msproject' = ouvert avec ce type pré-sélectionné.
  // Les deux passent par le même ImportModal, qui appelle le vrai endpoint
  // fonctionnel /api/import/upload (import_service.js) — plus de doublon
  // avec un flux "import" qui ne créait qu'un projet vide sans tâches.
  const [importType, setImportType] = useState(null);

  // Dropdown
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleProjectCreated = (newProject) => {
    setProjects(prev => [newProject, ...prev]);
  };

  const fetchProjects = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/projects`, {
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
      });
      if (!res.ok) throw new Error('Erreur lors du chargement des projets');
      setProjects(await res.json());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchProjects(); }, []);

  const formatCurrency = (amount) =>
    new Intl.NumberFormat('fr-DZ', { style: 'currency', currency: 'DZD' }).format(amount);

  const formatDate = (date) =>
    new Date(date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

  if (selectedProjectId) {
    return <ProjectDetails projectId={selectedProjectId} onBack={() => setSelectedProjectId(null)} />;
  }

  if (loading) return (
    <div className="flex h-screen bg-gray-100">
      <SideBar />
      <div className="flex-1 flex items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600" />
      </div>
    </div>
  );

  if (error) return (
    <div className="flex h-screen bg-gray-100">
      <SideBar />
      <div className="flex-1 flex items-center justify-center text-center p-6">
        <div>
          <p className="text-red-500 font-bold mb-4">⚠️ {error}</p>
          <button onClick={fetchProjects} className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 mx-auto">
            <RefreshCw className="w-4 h-4" /> Réessayer
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen bg-gray-100">
      <SideBar />

      <div className="flex-1 flex flex-col overflow-hidden">
        <main className="flex-1 overflow-y-auto p-6">

          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <h1 className="text-2xl font-bold text-gray-900">Gestion des Projets</h1>

            <div className="flex gap-2 items-center">
              {/* Search */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher..."
                  className="pl-9 pr-4 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 w-64 bg-white"
                />
              </div>

              {/* ── DROPDOWN BUTTON : création manuelle + import (Excel / MS Project) ── */}
              <div className="relative" ref={dropdownRef}>
                <button
                  onClick={() => setDropdownOpen(v => !v)}
                  className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-blue-700 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Nouveau
                  <ChevronDown className={`w-4 h-4 transition-transform ${dropdownOpen ? 'rotate-180' : ''}`} />
                </button>

                {dropdownOpen && (
                  <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl shadow-xl border border-gray-100 z-40 overflow-hidden">

                    {/* Option 1 – Manual */}
                    <button
                      onClick={() => { setDropdownOpen(false); setModalManual(true); }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-blue-50 hover:text-blue-700 transition-colors group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-blue-50 group-hover:bg-blue-100 flex items-center justify-center transition-colors">
                        <Building2 className="w-4 h-4 text-blue-600" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold">Créer manuellement</p>
                        <p className="text-xs text-gray-400">Formulaire de création</p>
                      </div>
                    </button>

                    <div className="h-px bg-gray-100 mx-3" />

                    {/* Option 2 – Excel (ouvre ImportModal en mode "excel") */}
                    <button
                      onClick={() => { setDropdownOpen(false); setImportType('excel'); }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-green-50 hover:text-green-700 transition-colors group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-green-50 group-hover:bg-green-100 flex items-center justify-center transition-colors">
                        <FileSpreadsheet className="w-4 h-4 text-green-600" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold">Importer Excel</p>
                        <p className="text-xs text-gray-400">Fichier .xlsx / .xls</p>
                      </div>
                    </button>

                    <div className="h-px bg-gray-100 mx-3" />

                    {/* Option 3 – MS Project (ouvre ImportModal en mode "msproject") */}
                    <button
                      onClick={() => { setDropdownOpen(false); setImportType('msproject'); }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-orange-50 hover:text-orange-700 transition-colors group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-orange-50 group-hover:bg-orange-100 flex items-center justify-center transition-colors">
                        <FolderOpen className="w-4 h-4 text-orange-500" />
                      </div>
                      <div className="text-left">
                        <p className="font-semibold">Importer MS Project</p>
                        <p className="text-xs text-gray-400">Fichier XML exporté</p>
                      </div>
                    </button>

                  </div>
                )}
              </div>
            </div>
          </div>

          {actionError && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex items-center justify-between">
              <span>{actionError}</span>
              <button onClick={() => setActionError(null)} className="font-bold" aria-label="Fermer">×</button>
            </div>
          )}

          {/* Table */}
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-gray-400 text-[10px] uppercase tracking-widest font-bold">
                    <th className="px-6 py-4">Détails du Projet</th>
                    <th className="px-6 py-4">Localisation</th>
                    <th className="px-6 py-4">Budget (Utilisé/Total)</th>
                    <th className="px-6 py-4">Status & Progrès</th>
                    <th className="px-6 py-4">Dates</th>
                    {isAdmin() && <th className="px-6 py-4 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {Array.isArray(projects) && projects.length > 0 ? (
                    projects.map(p => (
                      <tr
                        key={p.id}
                        onClick={() => setSelectedProjectId(p.id)}
                        className="hover:bg-gray-50/50 transition-all cursor-pointer group"
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg group-hover:bg-blue-600 group-hover:text-white transition-colors">
                              <Briefcase className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-gray-900">{p.name}</p>
                              <p className="text-[11px] text-gray-400 truncate max-w-45">{p.description}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 text-xs text-gray-600">
                            <MapPin className="w-3 h-3 text-red-400" />
                            <span>
                              {p.location_city || p.location_country
                                ? `${p.location_city || '—'}, ${p.location_country || ''}`
                                : '—'}
                            </span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-xs">
                            <p className="font-bold text-gray-900">{formatCurrency(p.budget_spent)}</p>
                            <p className="text-gray-400 text-[10px]">sur {formatCurrency(p.budget_total)}</p>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-col gap-2">
                            <span className={`w-fit px-2 py-0.5 rounded text-[9px] font-black uppercase
                              ${p.status === 'active' ? 'bg-green-100 text-green-700'
                                : p.status === 'on-hold' ? 'bg-amber-100 text-amber-700'
                                  : 'bg-gray-100 text-gray-700'}`}>
                              {p.status}
                            </span>
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1 bg-gray-100 rounded-full overflow-hidden">
                                <div className="bg-blue-600 h-full" style={{ width: `${p.progress}%` }} />
                              </div>
                              <span className="text-[10px] font-bold">{p.progress}%</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-[10px] text-gray-500 space-y-1">
                            <div className="flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              Début: {formatDate(p.start_date)}
                            </div>
                            <div className="flex items-center gap-1 font-bold text-blue-600">
                              <Clock className="w-3 h-3" />
                              Fin: {formatDate(p.end_date)}
                            </div>
                          </div>
                        </td>
                        {isAdmin() && (
                          <td className="px-6 py-4 text-right">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleDeleteProject(p);
                              }}
                              disabled={deletingProjectId === p.id}
                              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                              title="Supprimer le projet"
                              aria-label={`Supprimer ${p.name}`}
                            >
                              {deletingProjectId === p.id
                                ? <span className="animate-spin h-4 w-4 border-2 border-red-400 border-t-transparent rounded-full" />
                                : <Trash2 className="w-4 h-4" />}
                            </button>
                          </td>
                        )}
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={isAdmin() ? "6" : "5"} className="px-6 py-10 text-center text-gray-400 italic">
                        Aucun projet trouvé.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </main>
      </div>

      {/* Modals */}
      <NewProject open={modalManual} onOpenChange={setModalManual} onProjectCreated={handleProjectCreated} />
      <ImportModal
        open={importType !== null}
        fileType={importType}
        onOpenChange={(v) => setImportType(v ? importType : null)}
        onImported={fetchProjects}
      />
    </div>
  );
};

export default Projects;