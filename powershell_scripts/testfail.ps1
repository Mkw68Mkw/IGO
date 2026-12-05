param(
    [Parameter(Mandatory = $true, Position = 0)]
    [string]$Cluster,

    [Parameter(Mandatory = $true, Position = 1)]
    [string]$Ressource
)

Write-Output "ERROR from PowerShell! Cluster=$Cluster; Ressource=$Ressource"
exit 1
