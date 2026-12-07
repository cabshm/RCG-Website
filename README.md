# Radiation Consulting Group, LLC website

A lightweight landing page and nine browser tools. The website, Film
Dosimetry Lab and TG-51 Photon Worksheet live in this repository. Seven other apps are copied from the
`cabshm` GitHub repositories named in [`deploy/apps.json`](deploy/apps.json).
The public site is [rcgphysics.com](https://rcgphysics.com/).

This is a **new, separate website and domain**. `rcgphysics.com` was registered
at Porkbun on December 2, 2026 (Arizona time), with a displayed expiration of
December 3, 2027. Point only this new domain to the new VPS. Do not edit the
DNS records, web files, email settings, or HostGator account for
`radconsult.com`.

## What goes where

| Website URL | GitHub source |
| --- | --- |
| `/` | This `RCG-Website` repository |
| `/apps/film-dosimetry/` | `site/apps/film-dosimetry/index.html` in this repository |
| `/apps/tg51/` | `site/apps/tg51/` in this repository (SNC600c photon worksheet) |
| `/apps/aa-rert-merge/` | `cabshm/AA-ReRT-Merge`, `main` |
| `/apps/varian-collision-explorer/` | `cabshm/Varian-Collision-Explorer`, `main` |
| `/apps/eqd2-calculator/` | `cabshm/EQD2-Calculator`, `main` |
| `/apps/from-eqd2-to-d/` | `cabshm/from-EQD2-to-D`, `main` |
| `/apps/eqd2-calcs/` | `cabshm/EQD2-Calcs`, `main` |
| `/apps/dvh-constraints/` | `cabshm/DVHConstraints25tables`, `main` |
| `/apps/timmerman-constraints/` | `cabshm/TimmermanConstraintsCC`, `main` |

The additional `cabshm/Timmermans-Constraints` repository contains a Python
Streamlit application. The browser-based TimmermanConstraintsCC application
serves its lookup workflow on this small static VPS. The Streamlit repository
remains linked from the landing page as source code. The unrelated parking
project is excluded.

## Updates

`rcg-refresh.timer` runs five minutes after the last update. It checks the
website's `main` branch and the seven app branches, then publishes a new
release when one changes. The website switches to a complete new release in
one operation. If a clone, copy, or validation fails, the last working
release remains online. Film Dosimetry and TG-51 update when their files are changed in
the website's own GitHub repository. No GitHub password or deploy key is
stored on the VPS: all cloned repositories are public and read-only.

The TG-51 photon worksheet uses the SNC600c kQ fit from Alissa et al. (2022),
Eq. 3 and Table 6. An unofficial University of Wisconsin ADCL summary for
report ADW44148, dated January 5, 2026, lists S/N 252944005,
N_D,w = 5.135E+07 Gy/C, A_ion = 0.9994, and a January 5, 2028
recalibration due date. The +300 V bias was reported by the user and is also
listed in an older December 2023 formal report for this serial; it is not
verified by the 2026 summary. The old formal report says its coefficient was
corrected for 100% ion collection efficiency, which does not replace a linac
P_ion measurement. The worksheet leaves the separate polarity-treatment
choice to the physicist, without a certificate-confirmation gate. It blocks
on and after the listed recalibration due date. These values are specific to this
physical chamber, not generic calibration data. It does not perform electron
calculations because AAPM Report 385 does not recommend electron kQ factors
for SNC600c. Certificate values saved through the worksheet remain in the
visitor's browser; measurement files are downloaded locally as JSON. Normal
bias, opposite polarity, and low-voltage measurements each accept three charge
entries. The second and third copy the first until edited; zero entries are
excluded from each displayed average and from the dose calculation. Older
single-reading JSON worksheets load with the reading copied into all three
entries.

The original app repositories remain unchanged. The VPS runs only Nginx,
Python's standard library for the updater, and Git. It does not execute
application code on the server. TIFF files selected in Film Dosimetry are
processed in the visitor's browser and are not uploaded to this VPS.

Two existing apps currently request third-party JavaScript from CDNs for
PDF/ZIP export: AA-ReRT-Merge and TimmermanConstraintsCC. Review and host
those libraries locally before claiming fully self-contained operation for
those two apps. A web copy must be validated before it is used clinically.

## Provider and cost

For this static setup, the [Akamai/Linode Nanode 1 GB](https://www.akamai.com/cloud/pricing/cpu)
is listed at **$5/month** (1 GB RAM, 1 shared CPU, 25 GB storage, 1 TB
transfer, as checked December 2, 2026). Tax, optional backups, and
any future Python service cost extra. [DigitalOcean's 1 GB Basic Droplet](https://www.digitalocean.com/pricing/droplets)
is $6/month, for comparison. The $5 plan is suitable for the nine static
browser tools; the separate Streamlit app would need a different setup.
The domain is already registered at Porkbun, so do not buy it again or add a
Porkbun hosting plan for this VPS setup.

## Set up the VPS from scratch

These commands are for Ubuntu 24.04 LTS after the website code is in a new,
public `cabshm/RCG-Website` GitHub repository. Replace `SERVER_IP` with the
VPS public IP; do not paste a password or private SSH key into chat or GitHub.
Work through the steps one at a time.

1. Create an account at [Akamai Cloud](https://cloud.linode.com/). Create a
   **Linode** with Ubuntu 24.04 LTS, **Shared CPU / Nanode 1 GB**, and a US
   region near your visitors. Choose a label such as `rcg-web`.
2. On your Windows computer, use PowerShell to generate an SSH key if you do
   not already have one. Add **only the `.pub` public key** during server
   creation. Configure a Cloud Firewall allowing TCP 22 (SSH), 80 (HTTP),
   and 443 (HTTPS). Restrict port 22 to your own IP when practical.

   ```powershell
   ssh-keygen -t ed25519 -f "$env:USERPROFILE\.ssh\rcg_ed25519"
   Get-Content "$env:USERPROFILE\.ssh\rcg_ed25519.pub"
   ssh -i "$env:USERPROFILE\.ssh\rcg_ed25519" root@SERVER_IP
   ```

3. Create the public repository `cabshm/RCG-Website` and add this project's
   files, including the Film Dosimetry HTML file. In Porkbun's DNS settings
   for **`rcgphysics.com`**, create **A records** for `@` and `www` pointing
   to the VPS IPv4 address. Remove any conflicting parking A or CNAME records
   for those two hosts. DNS must resolve before requesting HTTPS. There is no
   need to transfer or edit the existing HostGator domain or hosting.
4. While connected by SSH, install the small server and clone the source:

   ```bash
   apt update
   apt install -y git python3 nginx snapd
   adduser --system --group --home /srv/rcg --shell /usr/sbin/nologin rcg
   install -d -m 755 -o rcg -g rcg /srv/rcg
   sudo -u rcg git clone https://github.com/cabshm/RCG-Website.git /srv/rcg/source
   install -m 644 /srv/rcg/source/deploy/rcg-refresh.service /etc/systemd/system/
   install -m 644 /srv/rcg/source/deploy/rcg-refresh.timer /etc/systemd/system/
   systemctl daemon-reload
   systemctl start rcg-refresh.service
   systemctl enable --now rcg-refresh.timer
   systemctl status rcg-refresh.service --no-pager
   ```

5. Add the new domain to Nginx:

   ```bash
   sed 's/__DOMAIN__/rcgphysics.com www.rcgphysics.com/' /srv/rcg/source/deploy/nginx.conf.template > /etc/nginx/sites-available/rcg
   ln -s /etc/nginx/sites-available/rcg /etc/nginx/sites-enabled/rcg
   rm -f /etc/nginx/sites-enabled/default
   nginx -t
   systemctl reload nginx
   ```

   Both DNS A records from step 3 must point to this VPS.

6. Install a free HTTPS certificate using
   [Certbot's Nginx instructions](https://certbot.eff.org/instructions?ws=nginx&os=snap):

   ```bash
   snap install --classic certbot
   ln -s /snap/bin/certbot /usr/local/bin/certbot
   certbot --nginx -d rcgphysics.com -d www.rcgphysics.com --redirect
   certbot renew --dry-run
   ```

7. Open the home page and all app routes in the browser. To see what the
   updater actually deployed:

   ```bash
   cat /srv/rcg/deployed-versions.json
   systemctl list-timers rcg-refresh.timer
   journalctl -u rcg-refresh.service -n 50 --no-pager
   ```

The refresh process reads public GitHub repositories. If a repository later
becomes private, configure read-only authentication separately; do not put a
token in this repository or the Nginx configuration.

## Local source check

Run `python3 deploy/sync.py --preview-dir /tmp/rcg-preview` to prepare the
landing page, Film Dosimetry Lab and TG-51 Photon Worksheet without network access. The other seven
apps are added when the VPS first clones their public GitHub repositories.

The TG-51 photon calculation checks are in `tests/tg51-calculator.test.mjs`:
`node --test tests/tg51-calculator.test.mjs`.
