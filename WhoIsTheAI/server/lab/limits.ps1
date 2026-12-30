# Run only in a fresh 64-bit PowerShell child. Limits apply to that job and its children.
if ([IntPtr]::Size -ne 8 -or $env:OS -ne 'Windows_NT') { throw 'Windows x64 required' }
$ErrorActionPreference='Stop'
Set-Location (Split-Path $PSScriptRoot)
$env:CUDA_VISIBLE_DEVICES='-1'
$env:LOCAL_LLM_ENABLED='false'
$env:OPENAI_API_KEY=''
$env:NODE_ENV='test'
$env:DOTENV_CONFIG_PATH='NUL'
$env:GIT_CONFIG_GLOBAL='NUL'
$env:GIT_OPTIONAL_LOCKS='0'
foreach ($var in Get-ChildItem Env:WITA_*) {
  [Environment]::SetEnvironmentVariable($var.Name,$null,'Process')
}
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public class Limits {
[DllImport("kernel32.dll",SetLastError=true)] public static extern IntPtr CreateJobObject(IntPtr attr,string name);
[DllImport("kernel32.dll",SetLastError=true)] public static extern bool SetInformationJobObject(IntPtr job,int cl,byte[] p,int size);
[DllImport("kernel32.dll",SetLastError=true)] public static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
}
'@
$j=[Limits]::CreateJobObject([IntPtr]::Zero,$null)
# x64 JOBOBJECT_EXTENDED_LIMIT_INFORMATION: affinity mask and aggregate committed bytes.
$limits=[byte[]]::new(144)
[BitConverter]::GetBytes([int]0x210).CopyTo($limits,16)
[BitConverter]::GetBytes([long]5).CopyTo($limits,48)
[BitConverter]::GetBytes([long]4294967296).CopyTo($limits,120)
if (![Limits]::SetInformationJobObject($j,9,$limits,144) -or
    ![Limits]::AssignProcessToJobObject($j,(Get-Process -Id $PID).Handle)) { throw 'Cannot set job limits' }
foreach ($rev in @('8571a17','working','working','8571a17','8571a17','working')) {
  node lab/boot.js $rev
  if ($LASTEXITCODE) { throw 'Boot failed' }
}
node --test
exit $LASTEXITCODE
