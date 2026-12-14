import { Mail } from 'lucide-react';

const AUTHOR_PROFILE = {
  name: 'Aaquib Akhtar',
  githubRepo: 'https://github.com/aaquibakhtar1/olist-web-dashboard',
  linkedin: 'https://www.linkedin.com/in/aaquib-akhtar-2b277822a',
  email: 'mailto:aaquibakhtar.96@gmail.com',
};

function GitHubIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 0.5C5.37 0.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58 0-.29-.01-1.05-.02-2.06-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.74.08-.73.08-.73 1.2.08 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.49 1 .11-.78.42-1.3.76-1.6-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6.01 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.24 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22 0 1.6-.01 2.89-.01 3.29 0 .32.22.7.83.58C20.56 22.3 24 17.8 24 12.5 24 5.87 18.63 0.5 12 0.5Z" />
    </svg>
  );
}

function LinkedInIcon({ size = 15 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M20.45 20.45h-3.55v-5.57c0-1.33-.03-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.36V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.26 2.37 4.26 5.46v6.28ZM5.34 7.43a2.06 2.06 0 1 1 0-4.12 2.06 2.06 0 0 1 0 4.12ZM7.12 20.45H3.56V9h3.56v11.45ZM22.22 0H1.77C.79 0 0 .77 0 1.72v20.56C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.72V1.72C24 .77 23.2 0 22.22 0Z" />
    </svg>
  );
}

export default function AuthorLinks({ compact = false }) {
  return (
    <div className={`author-links ${compact ? 'compact' : ''}`}>
      <span className="author-by">
        By <strong>{AUTHOR_PROFILE.name}</strong>
      </span>
      <div className="author-icon-group">
        <a
          href={AUTHOR_PROFILE.githubRepo}
          target="_blank"
          rel="noreferrer"
          className="icon-link-btn"
          aria-label="GitHub Repository"
          title="GitHub Repository"
        >
          <GitHubIcon size={14} />
          {!compact ? <span>GitHub</span> : null}
        </a>
        <a
          href={AUTHOR_PROFILE.linkedin}
          target="_blank"
          rel="noreferrer"
          className="icon-link-btn"
          aria-label="LinkedIn Profile"
          title="LinkedIn Profile"
        >
          <LinkedInIcon size={14} />
          {!compact ? <span>LinkedIn</span> : null}
        </a>
        <a
          href={AUTHOR_PROFILE.email}
          className="icon-link-btn"
          aria-label="Email Aaquib Akhtar"
          title="aaquibakhtar.96@gmail.com"
        >
          <Mail size={14} />
          {!compact ? <span>Email</span> : null}
        </a>
      </div>
    </div>
  );
}
