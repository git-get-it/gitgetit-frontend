import {Modal,GithubLink} from './UI'

export default function AboutModal({close}) {
  const versions=window.electronAPI.versions
  return <Modal title="About GitGetIt" close={close}>
    <p>GitHub issue triage with React, FastAPI and SQLite.</p>
    <h3>Runtime versions</h3>
    <div className="row wrap">Electron {versions.electron} · Chromium {versions.chrome} · Node {versions.node}</div>
    <h3>Contributors</h3>
    <div className="row wrap">
      {['suzzy-baka','spenzcir','pokau','x-Swastik-x'].map(login=>
        <GithubLink key={login} url={'https://github.com/'+login}>@{login}</GithubLink>)}
    </div>
  </Modal>
}
