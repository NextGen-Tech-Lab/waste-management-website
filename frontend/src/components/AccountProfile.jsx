import { useState } from 'react';
import { Alert, Avatar, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { useAuth } from '../utils/useAuth.js';
import './AccountProfile.css';

export function initialProfile(user = {}) {
  return {
    name: user.name || '', phone: user.phone || '', profilePicture: user.profilePicture || null,
    address: typeof user.address === 'string' ? { street: user.address } : { ...user.address },
    ward: user.ward || '', ...(user.role === 'admin'
      ? { department: user.department || '', jobTitle: user.jobTitle || '' }
      : { propertyType: user.propertyType || '' }),
  };
}

async function portrait(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw new Error('Choose a JPG, PNG or WebP image under 5 MB.');
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 224;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 224, 224);
    const side = Math.min(bitmap.width, bitmap.height);
    ctx.drawImage(bitmap, (bitmap.width-side)/2, (bitmap.height-side)/2, side, side, 0, 0, 224, 224);
    return canvas.toDataURL('image/jpeg', 0.8);
  } finally { bitmap.close(); }
}

export function ProfileFields({ form, setForm, admin = false, email, onPhotoBusy }) {
  const [photoError, setPhotoError] = useState('');
  const [reading, setReading] = useState(false);
  function change(key, value, address = false) {
    setForm(prev => address ? { ...prev, address: { ...prev.address, [key]: value } } : { ...prev, [key]: value });
  }
  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    setReading(true);
    onPhotoBusy(true);
    try { change('profilePicture', await portrait(file)); }
    catch (err) { setPhotoError(err.message.includes('Choose') ? err.message : 'This image could not be opened. Try another file.'); }
    finally { setReading(false); onPhotoBusy(false); }
  }
  function field(label, key, options = {}, address = false) {
    return <label className={key === 'street' ? 'account-wide' : ''}>{label}
      <input name={address ? 'address.' + key : key} value={(address ? form.address[key] : form[key]) || ''}
        maxLength={address ? 200 : 100} onChange={e => change(key, e.target.value, address)} {...options} />
    </label>;
  }
  return <>
    <div className="account-identity">
      <Avatar src={form.profilePicture} sx={{ width: 68, height: 68, bgcolor: '#275843', fontSize: 26 }}>
        {form.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || (admin ? 'A' : 'C')}
      </Avatar>
      <div><strong>Profile photo</strong><small>JPG, PNG or WebP · Up to 5 MB</small>
        <div className="account-photo-actions"><label className="account-upload">{reading ? 'Processing…' : form.profilePicture ? 'Change photo' : 'Upload photo'}
          <input type="file" accept="image/jpeg,image/png,image/webp" aria-label="Upload profile photo" onChange={upload} disabled={reading}/>
        </label>{form.profilePicture && <button type="button" disabled={reading} onClick={() => change('profilePicture', null)}>Remove</button>}</div>
      </div>
    </div>
    {photoError && <Alert severity="error">{photoError}</Alert>}
    <fieldset><legend>Contact details</legend><div className="account-grid">
      {field('Full name', 'name', { required: true, autoComplete: 'name', pattern: '.*\\S.*' })}
      {field('Phone number', 'phone', { required: true, type: 'tel', autoComplete: 'tel', pattern: '(?:[^0-9]*[0-9]){10,15}[^0-9]*', title: 'Enter a phone number with 10 to 15 digits' })}
      {email && <label className="account-wide">Account email<input type="email" value={email} readOnly /></label>}
    </div></fieldset>
    <fieldset><legend>{admin ? 'Municipal assignment' : 'Collection details'}</legend><div className="account-grid">
      {admin ? <>{field('Department', 'department')}{field('Job title', 'jobTitle')}</> :
        <label>Property type<select name="propertyType" value={form.propertyType} onChange={e => change('propertyType', e.target.value)}>
          <option value="">Select property type</option>{['Apartment','Independent house','Shared residence','Other'].map(t => <option key={t}>{t}</option>)}
        </select></label>}
      {field(admin ? 'Service ward or zone' : 'Collection ward or zone', 'ward')}
    </div></fieldset>
    <fieldset><legend>{admin ? 'Office address' : 'Residential address'}</legend><div className="account-grid">
      {field('Street address', 'street', { autoComplete: 'street-address' }, true)}
      {field('City', 'city', { autoComplete: 'address-level2' }, true)}
      {field('State', 'state', { autoComplete: 'address-level1' }, true)}
      {field('Postal code', 'zipcode', { autoComplete: 'postal-code' }, true)}
      {field('Country', 'country', { autoComplete: 'country-name' }, true)}
    </div></fieldset>
  </>;
}

export default function AccountProfile({ onClose }) {
  const { user, updateProfile } = useAuth();
  const [form, setForm] = useState(() => initialProfile(user));
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [error, setError] = useState('');
  const admin = user.role === 'admin';
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try { await updateProfile(form); onClose(); }
    catch (err) { setError(err.response?.data?.message || 'Could not save your changes. Please try again.'); }
    finally { setBusy(false); }
  }
  return <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm" aria-labelledby="account-title">
    <DialogTitle id="account-title"><small className="account-kicker">{admin ? 'Municipal administration' : 'Citizen services'}</small>
      {admin ? 'Administrator profile' : 'Citizen profile'}
      <IconButton aria-label="Close profile" onClick={onClose} disabled={busy} sx={{ position: 'absolute', right: 14, top: 16 }}><CloseIcon /></IconButton>
    </DialogTitle>
    <DialogContent dividers><form className="account-form" id="account-edit" onSubmit={save}>
      <ProfileFields form={form} setForm={setForm} admin={admin} email={user.email} onPhotoBusy={setPhotoBusy}/>
      {error && <Alert severity="error">{error}</Alert>}
    </form></DialogContent>
    <DialogActions sx={{ p: 2 }}><Button onClick={onClose} disabled={busy}>Cancel</Button>
      <Button variant="contained" color="success" form="account-edit" type="submit" disabled={busy || photoBusy}>{busy ? 'Saving…' : 'Save changes'}</Button>
    </DialogActions>
  </Dialog>;
}
