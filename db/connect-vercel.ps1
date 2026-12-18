$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
$release = Join-Path (Get-Location) '.local/web-release'
$link = Get-Content (Join-Path $release '.vercel/project.json') -Raw | ConvertFrom-Json
if ($link.projectId -ne 'prj_sr7WCWlK0ljMdVAkdx6maTHPp1UN' -or $link.orgId -ne 'team_ToMvvwzxwMeX7e4HQwIZZBaW') { throw 'Periksa tautan proyek Vercel.' }
$cli = Join-Path (Split-Path (Get-Command vercel.cmd).Source) 'node_modules/vercel/dist/vc.js'
if (!(Test-Path $cli)) { throw 'CLI Vercel tidak tersedia.' }
Write-Host 'Gunakan MySQL online khusus klinik. Database kosong akan diinisialisasi. Data lokal tidak disalin.'
$secret = Read-Host 'URL mysql://user:password@host:port/database (input disembunyikan)' -AsSecureString
$ca = Read-Host 'Lokasi sertifikat CA PEM jika diperlukan, atau Enter untuk CA sistem'
try {
  $env:ONLINE_MYSQL_URL = [System.Net.NetworkCredential]::new('', $secret).Password
  if ($ca) { $env:MYSQL_CA_PEM = Get-Content -Raw -LiteralPath $ca }
  node db/publish-online.mjs $cli
  if ($LASTEXITCODE -ne 0) { throw 'Aktivasi belum selesai.' }
} finally {
  $secret.Dispose()
  Remove-Item Env:ONLINE_MYSQL_URL -ErrorAction SilentlyContinue
  Remove-Item Env:MYSQL_CA_PEM -ErrorAction SilentlyContinue
}
Set-Location $release
vercel.cmd deploy --prod --yes --scope irwans-projects-3b609aa7
if ($LASTEXITCODE -ne 0) { throw 'Deployment gagal.' }
Invoke-RestMethod -Uri 'https://klinik-drg-anindyajati.vercel.app/api/registration-options' -Headers @{'X-Clinic'='1'} | Out-Null
Write-Host 'API klinik aktif.'
