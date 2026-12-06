import React, { useState } from 'react';
import { Shield, Building2, X, User, Mail, Phone, Briefcase, ShieldCheck } from 'lucide-react';

// Utilisation de "export default" pour correspondre à votre import sans accolades
export default function NewUser({ open, onOpenChange, onSubmit }) {
  const initialForm = {
    name: '',
    email: '',
    role: 'ingenieur',
    password: '',
    phone: '',
    company: ''
  };

  const [formData, setFormData] = useState(initialForm);

  // Logique spécifique pour le téléphone : chiffres uniquement + préfixe '+'
  const handlePhoneChange = (val) => {
    const numbersOnly = val.replace(/\D/g, '');
    const formatted = numbersOnly.length > 0 ? '+' + numbersOnly : '';
    setFormData({ ...formData, phone: formatted });
  };

  const handleClose = () => {
    setFormData((current) => ({ ...current, password: '' }));
    onOpenChange(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const created = await onSubmit(formData);
    if (created === false) return;
    setFormData(initialForm);
    onOpenChange(false);
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-2xl animate-in zoom-in duration-200">
        
        {/* Header */}
        <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
          <div>
            <h2 className="text-xl font-bold text-gray-900">Add Team Member</h2>
            <p className="text-sm text-gray-500">Définissez son mot de passe initial.</p>
          </div>
          <button 
            type="button"
            onClick={handleClose}
            className="p-2 hover:bg-gray-200 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          
          {/* Full Name */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
              <User size={12} /> Full Name *
            </label>
            <input 
              required
              type="text" 
              placeholder="John Doe"
              className="w-full p-2.5 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              value={formData.name}
              onChange={(e) => setFormData({...formData, name: e.target.value})}
            />
          </div>

          {/* Email Address */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
              <Mail size={12} /> Email Address *
            </label>
            <input 
              required
              type="email" 
              placeholder="john@company.com"
              className="w-full p-2.5 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              value={formData.email}
              onChange={(e) => setFormData({...formData, email: e.target.value})}
            />
          </div>

          {/* Password */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-500 uppercase">Mot de passe *</label>
            <input
              required
              type="password"
              minLength={6}
              autoComplete="new-password"
              placeholder="6 caractères minimum"
              className="w-full p-2.5 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              value={formData.password}
              onChange={(e) => setFormData({ ...formData, password: e.target.value })}
            />
          </div>

          {/* Role Selection */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-500 uppercase">Role *</label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setFormData({...formData, role: 'ingenieur'})}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all ${
                  formData.role === 'ingenieur' 
                  ? 'border-blue-600 bg-blue-50 text-blue-600' 
                  : 'border-gray-100 bg-white text-gray-400'
                }`}
              >
                <Shield size={20} />
                <span className="text-xs font-bold mt-1">Ingénieur</span>
              </button>
              <button
                type="button"
                onClick={() => setFormData({...formData, role: 'chef_projet'})}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all ${
                  formData.role === 'chef_projet' 
                  ? 'border-emerald-600 bg-emerald-50 text-emerald-600' 
                  : 'border-gray-100 bg-white text-gray-400'
                }`}
              >
                <Building2 size={20} />
                <span className="text-xs font-bold mt-1">Chef de projet</span>
              </button>
              <button
                type="button"
                onClick={() => setFormData({...formData, role: 'sous_admin'})}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all ${
                  formData.role === 'sous_admin'
                  ? 'border-violet-600 bg-violet-50 text-violet-600'
                  : 'border-gray-100 bg-white text-gray-400'
                }`}
              >
                <ShieldCheck size={20} />
                <span className="text-xs font-bold mt-1">Sous-admin</span>
              </button>
            </div>
            <p className="text-[10px] text-gray-400 leading-tight mt-2">
              Sélectionnez le rôle attribué au nouvel utilisateur.
            </p>
          </div>

          {/* Phone Number */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
              <Phone size={12} /> Phone Number
            </label>
            <input 
              type="text" 
              placeholder="+213..."
              className="w-full p-2.5 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 font-mono"
              value={formData.phone}
              onChange={(e) => handlePhoneChange(e.target.value)}
            />
          </div>

          {/* Company */}
          <div className="space-y-1">
            <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-1">
              <Briefcase size={12} /> Company
            </label>
            <input 
              type="text" 
              placeholder="Company name"
              className="w-full p-2.5 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
              value={formData.company}
              onChange={(e) => setFormData({...formData, company: e.target.value})}
            />
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 border-t border-gray-100">
            <button 
              type="button"
              onClick={handleClose}
              className="flex-1 px-4 py-2.5 border border-gray-200 text-gray-600 font-bold rounded-xl hover:bg-gray-50 transition-all"
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="flex-1 px-4 py-2.5 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all"
            >
              Add User
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}