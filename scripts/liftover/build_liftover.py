#!/usr/bin/env python3
"""Alignment-derived coordinate correspondence between Chinese Spring assemblies
(public/data/liftover/<from>__<to>.tsv), read by src/lib/liftover.ts.

Assemblies (same accession, Chinese Spring, so whole-chromosome alignment is valid):
  IWGSC RefSeq v1.0  GCA_900519105.1  - the website's reference
  IWGSC RefSeq v2.1  GCA_018294505.1  - Zhu et al. 2021, Plant J 107:303

Method (as in AmaranthQTLdb scripts/liftover.py):
  each v2.1 chromosome is aligned to the same v1.0 chromosome with minimap2 -x asm5 (chaining, no base-level
  alignment) in 500-kb pieces of the v2.1 chromosome, keeping primary alignments with MAPQ >= 5 and block length >= 10 kb. Overlapping blocks are resolved
  greedily, longest first, so that blocks are disjoint on both assemblies. A block is written as
  chromosome srcStart srcEnd dstStart dstEnd (dstStart > dstEnd for a reversed block); positions inside a block are
  placed proportionally (error well under 1 kb on >= 10 kb same-genotype blocks), positions in gaps are not converted.
  Both directions are written from the same blocks.
Checks: block coverage of each chromosome >= 90% on both assemblies, else the script stops.

Usage: python3 scripts/liftover/build_liftover.py   (needs minimap2; ~5 GB download; several hours on a laptop)
"""
import gzip, os, re, subprocess, sys, urllib.request, json, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
G = ROOT / 'data_raw/genomes'
OUT = ROOT / 'public/data/liftover'
PQ = pathlib.Path(os.environ.get('PQ', ROOT.parent / 'PolyploidQTLome'))
THREADS = os.environ.get('THREADS', '4')
CHUNK = 500_000
CHRS = [f'{i}{g}' for i in range(1, 8) for g in 'ABD']
NCBI = 'https://ftp.ncbi.nlm.nih.gov/genomes/all/GCA'
ASM = {
    'IWGSC RefSeq v1.0': ('GCA_900519105.1', 'IWGSC_CS_RefSeq_v1.0'),
    'IWGSC RefSeq v2.1': ('GCA_018294505.1', 'IWGSC_CS_RefSeq_v2.1'),
}


def log(*a):
    print(*a, flush=True)


def ftp_base(acc, name):
    # the folder name is <acc>_<assembly name as NCBI spells it>; read it from the listing
    n = acc.split('_')[1].split('.')[0]
    parent = f'{NCBI}/{n[0:3]}/{n[3:6]}/{n[6:9]}/'
    listing = subprocess.run(['curl', '-s', '-f', parent], capture_output=True, text=True, check=True).stdout
    folder = re.search(rf'({re.escape(acc)}_[^/"]+)/', listing).group(1)
    return f'{parent}{folder}/{folder}'


def fetch(url, dest):
    if dest.exists() and dest.stat().st_size > 0:
        return
    log('download', url)
    tmp = dest.with_suffix(dest.suffix + '.part')
    subprocess.run(['curl', '-s', '-f', '-L', '--retry', '5', '-C', '-', '-o', str(tmp), url], check=True)
    tmp.rename(dest)


def chrom_names(report):
    """GenBank accession -> 1A..7D from the NCBI assembly report."""
    m = {}
    for line in open(report, encoding='utf-8'):
        if line.startswith('#'):
            continue
        f = line.rstrip('\n').split('\t')
        if len(f) > 6 and f[1] == 'assembled-molecule':
            name = f[2].strip().upper()   # Assigned-Molecule column: 1A..7D, Un
            if name in CHRS:
                m[f[4]] = name
    return m


def split(fna, names, prefix):
    """Write one FASTA per chromosome (prefix.<chr>.fa); skip if present."""
    if all((G / f'{prefix}.{c}.fa').exists() for c in CHRS):
        return
    out = None
    with gzip.open(fna, 'rt') as fh:
        for line in fh:
            if line.startswith('>'):
                if out:
                    out.close(); out = None
                acc = line[1:].split()[0]
                c = names.get(acc)
                if c:
                    out = open(G / f'{prefix}.{c}.fa', 'w'); out.write(f'>{c}\n')
            elif out:
                out.write(line)
    if out:
        out.close()


def blocks_from_paf(paf):
    rows = []
    for line in open(paf):
        f = line.split('\t')
        if 'tp:A:P' not in line or int(f[11]) < 5:
            continue
        off = int(f[0]) if f[0].isdigit() else 0   # chunk offset on the v2.1 chromosome
        qs, qe, strand, ts, te = off + int(f[2]), off + int(f[3]), f[4], int(f[7]), int(f[8])
        if min(qe - qs, te - ts) < 10_000:
            continue
        rows.append((qs, qe, strand, ts, te))
    rows.sort(key=lambda r: -(r[1] - r[0]))
    keep, qiv, tiv = [], [], []
    ov = lambda iv, a, b: any(a < y and x < b for x, y in iv)
    for r in rows:   # greedy: longest blocks first, disjoint on both assemblies
        if ov(qiv, r[0], r[1]) or ov(tiv, r[3], r[4]):
            continue
        keep.append(r); qiv.append((r[0], r[1])); tiv.append((r[3], r[4]))
    return sorted(keep, key=lambda r: r[3])


def main():
    G.mkdir(parents=True, exist_ok=True); OUT.mkdir(parents=True, exist_ok=True)
    files = {}
    for label, (acc, name) in ASM.items():
        local = PQ / 'data/genomes/wheat' / f'{acc}_genomic.fna.gz'
        local_rep = PQ / 'data/genomes/wheat' / f'{acc}_assembly_report.txt'
        rep = local_rep if local_rep.exists() else G / f'{acc}_assembly_report.txt'
        fna = local if local.exists() else G / f'{acc}_genomic.fna.gz'
        if not (local.exists() and local_rep.exists()):
            base = ftp_base(acc, name)
            if not local_rep.exists():
                fetch(base + '_assembly_report.txt', rep)
            if not local.exists():
                fetch(base + '_genomic.fna.gz', fna)
        names = chrom_names(rep)
        if len(set(names.values())) != 21:
            sys.exit(f'CHECK FAILED: {label}: found {len(set(names.values()))} chromosomes in the assembly report')
        prefix = acc
        split(fna, names, prefix)
        files[label] = prefix
    src, dst = 'IWGSC RefSeq v1.0', 'IWGSC RefSeq v2.1'
    fwd, rev, stats = [], [], {}
    for c in CHRS:
        t = G / f'{files[src]}.{c}.fa'; q = G / f'{files[dst]}.{c}.fa'
        paf = G / f'v21_to_v10.{c}.paf'
        if not paf.exists() or paf.stat().st_size == 0:
            log('align', c)
            # The query chromosome is cut into 500-kb pieces (name = offset) so that minimap2 never chains
            # anchors along a whole 800-Mb sequence, which needs far more memory than a laptop has.
            chunks = G / f'v21.{c}.chunks.fa'
            seq = ''.join(l.strip() for l in open(q) if not l.startswith('>'))
            with open(chunks, 'w') as fh:
                for off in range(0, len(seq), CHUNK):
                    piece = seq[off:off + CHUNK]
                    if piece.count('N') < 0.5 * len(piece):
                        fh.write(f'>{off}\n{piece}\n')
            del seq
            with open(str(paf) + '.part', 'w') as fh:
                subprocess.run(['minimap2', '-x', 'asm5', '-t', THREADS, '--secondary=no', str(t), str(chunks)], stdout=fh,
                               stderr=subprocess.DEVNULL, check=True)
            os.rename(str(paf) + '.part', paf)
            chunks.unlink()
        b = blocks_from_paf(paf)
        cov_t = sum(r[4] - r[3] for r in b); cov_q = sum(r[1] - r[0] for r in b)
        tlen = sum(len(l) - 1 for l in open(t) if not l.startswith('>'))
        qlen = sum(len(l) - 1 for l in open(q) if not l.startswith('>'))
        stats[c] = {'blocks': len(b), 'cov_v10': round(cov_t / tlen, 4), 'cov_v21': round(cov_q / qlen, 4)}
        log(c, stats[c])
        for qs, qe, strand, ts, te in b:
            # v1.0 -> v2.1
            fwd.append((c, ts, te, qs if strand == '+' else qe, qe if strand == '+' else qs))
            rev.append((c, qs, qe, ts if strand == '+' else te, te if strand == '+' else ts))
    bad = {c: s for c, s in stats.items() if min(s['cov_v10'], s['cov_v21']) < 0.90}
    if bad:
        sys.exit(f'CHECK FAILED: block coverage below 90%: {bad}')
    hdr = '# chromosome\tsrcStart\tsrcEnd\tdstStart\tdstEnd   (minimap2 asm5 blocks >= 10 kb, MAPQ >= 5; build_liftover.py)\n'
    for name, rows in [('IWGSC_RefSeq_v1.0__IWGSC_RefSeq_v2.1.tsv', fwd), ('IWGSC_RefSeq_v2.1__IWGSC_RefSeq_v1.0.tsv', rev)]:
        with open(OUT / name, 'w') as fh:
            fh.write(hdr)
            for r in sorted(rows, key=lambda r: (r[0], r[1])):
                fh.write('\t'.join(map(str, r)) + '\n')
    (OUT / 'manifest.json').write_text(json.dumps({
        'pairs': [{'from': src, 'to': dst, 'file': 'IWGSC_RefSeq_v1.0__IWGSC_RefSeq_v2.1.tsv'},
                  {'from': dst, 'to': src, 'file': 'IWGSC_RefSeq_v2.1__IWGSC_RefSeq_v1.0.tsv'}],
        'method': 'minimap2 -x asm5 per chromosome; primary, MAPQ >= 5, blocks >= 10 kb, disjoint (greedy, longest first)',
        'stats': stats}, indent=1))
    log('done', json.dumps(stats))


if __name__ == '__main__':
    main()
