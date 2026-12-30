import { useState } from 'react';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import { useNavigate } from 'react-router-dom';

const offices = [
  {
    name: 'Solid Waste Management Department',
    phone: '044 2561 9228', tel: '+914425619228', email: 'seswm@chennaicorporation.gov.in',
    address: 'Ripon Building, EVR Salai, Chennai 600003',
    source: 'https://portal.chennaicorporation.gov.in/gcc/department/solid-waste-management/',
  },
  {
    name: 'Teynampet zonal office · Zone IX',
    phone: '044 2817 0738', tel: '+914428170738', email: 'aczone9@chennaicorporation.gov.in',
    address: '4, 4th Cross Street, Lake View Road, Nungambakkam, Chennai 600034',
    source: 'https://chennaicorporation.gov.in/gcc/who-is-who/',
  },
];

export default function CitizenContact({ publicLink = false }) {
  const [view, setView] = useState(null);
  const navigate = useNavigate();
  return <>
    {publicLink ? <button onClick={() => setView('details')}>Contact Us</button> : <section className="card citizen-contact">
    <h3 className="card-title">Contact us</h3>
    <p>Report a waste collection issue or get in touch with a municipal office.</p>
    <button className="btn-edit" onClick={() => setView('choose')}>Contact us</button>
    </section>}
    <Dialog open={Boolean(view)} onClose={() => setView(null)} fullWidth maxWidth="sm" aria-labelledby="citizen-contact-title">
      <DialogTitle id="citizen-contact-title">{view === 'details' ? 'Municipal contact details' : 'Contact us'}</DialogTitle>
      <DialogContent dividers>
        {view === 'choose' ? <div className="contact-choices">
          <button onClick={() => navigate('/user/complaints', { state: { createComplaint: true } })}>
            <strong>Raise a complaint</strong><span>Report an issue and track its progress.</span>
          </button>
          <button onClick={() => setView('details')}>
            <strong>Contact details</strong><span>Call, email or find directions to an office.</span>
          </button>
        </div> : view === 'details' && <div className="office-directory">
          <p>Chennai civic helpline <a href="tel:1913">1913</a></p>
          {offices.map(office => <section key={office.email}>
            <h3>{office.name}</h3>
            <address>{office.address}</address>
            <a href={'tel:' + office.tel}>{office.phone}</a>
            <a href={'mailto:' + office.email}>{office.email}</a>
            <div className="office-links">
              <a href={'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(office.address)} target="_blank" rel="noopener noreferrer">Directions in Google Maps</a>
              <a href={office.source} target="_blank" rel="noopener noreferrer">Official directory</a>
            </div>
          </section>)}
        </div>}
      </DialogContent>
      <DialogActions>{!publicLink && view === 'details' && <Button onClick={() => setView('choose')}>Back</Button>}
        <Button onClick={() => setView(null)}>Close</Button>
      </DialogActions>
    </Dialog>
  </>;
}
