import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';
import CitizenContact from './CitizenContact.jsx';
import { useState } from 'react';

const help = {
  'Privacy Policy': 'This student demo stores profile details, reports, uploads and comments in MongoDB Atlas. Reports may include coordinates. Comments are visible to other users. Drafts stay on this device. Maps and embedded videos connect to third-party services. Use fictional data only.',
  'Terms of Service': 'This is a student simulation. Reports stay in the demo and do not request a municipal pickup. For real issues, use Contact Us to reach the city directly.',
  Accessibility: 'Use Tab and Shift+Tab to move between controls, Enter to activate links and Escape to dismiss dialogs. You can search by place name without sharing your location.',
  Sitemap: <nav aria-label="Sitemap">{[['Register','/register'],['Schemes','/schemes'],['Impact','/impact'],['Resources','/resources'],['Calculators','/resources/tools-calculators']].map(([label, path]) => <p key={path}><a href={path}>{label}</a></p>)}</nav>,
};

export default function PortalLinks() {
  const [topic, setTopic] = useState(null);
  return <>
    {Object.keys(help).map(key => <button key={key} onClick={() => setTopic(key)}>{key}</button>)}
    <CitizenContact publicLink />
    <Dialog open={Boolean(topic)} onClose={() => setTopic(null)} fullWidth maxWidth="sm">
      <DialogTitle>{topic}</DialogTitle>
      <DialogContent dividers>{help[topic]}</DialogContent>
      <DialogActions><Button onClick={() => setTopic(null)}>Close</Button></DialogActions>
    </Dialog>
  </>;
}
