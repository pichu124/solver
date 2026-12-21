#!/usr/bin/env python3
"""Move the library tree (layout in scripts/hf-library.mjs) to and from the Hugging Face
dataset that serves it (HF_LIBRARY_REPO, default pichu124/solver-library). Writes need
HF_TOKEN (a write token; stored as the GitHub secret of the same name).

  python3 scripts/hf_library.py download DIR [PATTERN ...]
      Download the tree (or the paths matching the glob patterns, e.g. 'index.json'
      '*/index.json') into DIR.
  python3 scripts/hf_library.py upload-all DIR
      Upload a whole tree written by `hf-library.mjs export`: one commit per scenario
      folder, then the manifest (so the manifest never lists a scenario before its files).
  python3 scripts/hf_library.py verify-hashes DIR
      Check that every file of a local tree (e.g. from `hf-library.mjs export`) is in the
      dataset with the same content, by SHA-256 (LFS/xet files) or git blob id, from the
      dataset's file listing: no per-file download.
  python3 scripts/hf_library.py add SCENARIO SRC
      Add solved flops (SRC: CODE.bin + CODE.json pairs, or CODE.mw + CODE.json) to the
      scenario: reads the current indexes, runs `hf-library.mjs add`, and commits the new
      files and indexes in one commit on top of the head it read, retrying if another
      job committed first. Safe to repeat: the same flops replace themselves.
"""
import hashlib
import os
import random
import subprocess
import sys
import tempfile
import time

from huggingface_hub import CommitOperationAdd, HfApi, hf_hub_download, snapshot_download
try:
    from huggingface_hub.errors import EntryNotFoundError
except ImportError:  # older huggingface_hub
    from huggingface_hub.utils import EntryNotFoundError

REPO = os.environ.get('HF_LIBRARY_REPO', 'pichu124/solver-library')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
api = HfApi()


def download(dest, patterns):
    # Exact paths go through the file resolver one by one: snapshot_download first asks the
    # repo API for the whole file list, a heavy call that Hugging Face rate-limits (429).
    exact = patterns and not any(c in p for p in patterns for c in '*?[')
    # Many jobs start at once and Hugging Face answers some with 429: wait and retry.
    for attempt in range(1, 11):
        try:
            if exact:
                for p in patterns:
                    try:
                        hf_hub_download(REPO, p, repo_type='dataset', local_dir=dest)
                    except EntryNotFoundError:
                        pass
            else:
                snapshot_download(REPO, repo_type='dataset', local_dir=dest,
                                  allow_patterns=patterns or None, max_workers=16)
            return
        except Exception as e:
            if attempt == 10:
                raise
            wait = min(120, 5 * attempt) + random.random() * 15
            print(f'download attempt {attempt} failed ({type(e).__name__}); retry in {wait:.0f}s', file=sys.stderr, flush=True)
            time.sleep(wait)


def head_commit():
    # The refs endpoint is light; repo_info also returns every file of the dataset.
    for b in api.list_repo_refs(REPO, repo_type='dataset').branches:
        if b.name == 'main':
            return b.target_commit
    return api.repo_info(REPO, repo_type='dataset').sha


def upload_all(folder):
    if not api.repo_exists(REPO, repo_type='dataset'):
        api.create_repo(REPO, repo_type='dataset', private=False)
    for name in sorted(os.listdir(folder)):
        sub = os.path.join(folder, name)
        if not os.path.isdir(sub):
            continue
        # Hugging Face limits commits per hour: skip a folder already there (same index.json).
        try:
            with tempfile.TemporaryDirectory() as tmp:
                got = hf_hub_download(REPO, f'{name}/index.json', repo_type='dataset', local_dir=tmp)
                if open(got, 'rb').read() == open(os.path.join(sub, 'index.json'), 'rb').read():
                    print('already there:', name, flush=True)
                    continue
        except EntryNotFoundError:
            pass
        for attempt in range(1, 6):
            try:
                api.upload_folder(repo_id=REPO, repo_type='dataset', folder_path=sub, path_in_repo=name,
                                  commit_message=f'{name}: library files')
                print('uploaded', name, flush=True)
                break
            except Exception as e:
                if attempt == 5:
                    raise
                print(f'{name}: attempt {attempt} failed ({type(e).__name__}: {str(e)[:200]})', flush=True)
                time.sleep(30 * attempt)
    api.upload_file(repo_id=REPO, repo_type='dataset', path_or_fileobj=os.path.join(folder, 'index.json'),
                    path_in_repo='index.json', commit_message='Library manifest')
    print('uploaded index.json')


def verify_hashes(folder):
    remote = {}
    for f in api.list_repo_tree(REPO, repo_type='dataset', recursive=True):
        if getattr(f, 'blob_id', None) is not None:
            remote[f.path] = f
    n, bad = 0, []
    for root, _, files in os.walk(folder):
        for name in files:
            local = os.path.join(root, name)
            rel = os.path.relpath(local, folder).replace(os.sep, '/')
            data = open(local, 'rb').read()
            r = remote.get(rel)
            n += 1
            if r is None:
                bad.append(f'{rel}: missing')
            elif r.lfs is not None:
                if r.lfs.sha256 != hashlib.sha256(data).hexdigest():
                    bad.append(f'{rel}: sha256 differs')
            elif r.blob_id != hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest():
                bad.append(f'{rel}: git blob differs')
    print(f'{n} files checked against {len(remote)} in {REPO} · {len(bad)} differences')
    if bad:
        print('\n'.join(bad[:50]))
        sys.exit(1)


def add(scenario, src):
    # About 40 minutes of retries: a 429 from Hugging Face can last more than 10 minutes.
    for attempt in range(1, 21):
        try:
            head = head_commit()
            with tempfile.TemporaryDirectory() as tmp:
                for f in ('index.json', f'{scenario}/index.json'):
                    try:
                        hf_hub_download(REPO, f, repo_type='dataset', revision=head, local_dir=tmp)
                    except EntryNotFoundError:
                        pass
                out = subprocess.run(['node', os.path.join(ROOT, 'scripts', 'hf-library.mjs'), 'add', tmp, scenario, src],
                                     check=True, stdout=subprocess.PIPE, text=True).stdout.split()
                flops = sum(1 for p in out if '/flops/' in p)
                if not flops:
                    print('nothing to add')
                    return
                ops = [CommitOperationAdd(path_in_repo=p, path_or_fileobj=os.path.join(tmp, p)) for p in out]
                api.create_commit(REPO, repo_type='dataset', operations=ops, parent_commit=head,
                                  commit_message=f'{scenario}: +{flops} flops')
                print(f'committed {flops} flops to {REPO}/{scenario}')
                return
        except subprocess.CalledProcessError:
            raise
        except Exception as e:  # head moved, network error, ... : a retry is harmless
            wait = min(180, 10 * attempt) + random.random() * 20
            print(f'attempt {attempt} failed ({type(e).__name__}: {str(e)[:200]}); retry in {wait:.0f}s', flush=True)
            time.sleep(wait)
    sys.exit('add failed')


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'download':
        download(args[0], args[1:])
    elif cmd == 'verify-hashes':
        verify_hashes(args[0])
    elif cmd == 'upload-all':
        upload_all(args[0])
    elif cmd == 'add':
        add(args[0], os.path.abspath(args[1]))
    else:
        sys.exit(__doc__)
