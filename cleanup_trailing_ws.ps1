$files = @(
    'c:\Users\lg\Desktop\fridgeon\index.html',
    'c:\Users\lg\Desktop\fridgeon\netlify\functions\gemini.js',
    'c:\Users\lg\Desktop\fridgeon\public\icon.svg',
    'c:\Users\lg\Desktop\fridgeon\src\components\AiScanner.jsx',
    'c:\Users\lg\Desktop\fridgeon\src\components\Dashboard.jsx',
    'c:\Users\lg\Desktop\fridgeon\src\components\Header.jsx',
    'c:\Users\lg\Desktop\fridgeon\src\components\IngredientDetail.jsx',
    'c:\Users\lg\Desktop\fridgeon\src\components\MobileNav.jsx',
    'c:\Users\lg\Desktop\fridgeon\src\components\RecipeRecommendations.jsx',
    'c:\Users\lg\Desktop\fridgeon\src\services\geminiService.js'
)

foreach ($f in $files) {
    (Get-Content $f -Raw) -replace '[ \t]+(?=\r?\n)','' | Set-Content $f -Encoding UTF8
}
Write-Output 'Cleanup done.'
$report = @()
foreach ($f in $files) {
    if (Select-String -Path $f -Pattern '[ \t]+$' -AllMatches) {
        $report += "$f : trailing whitespace still present"
    } else {
        $report += "$f : clean"
    }
}
$report | Out-String