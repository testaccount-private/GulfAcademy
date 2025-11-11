const esbuild = require('esbuild');
const { globSync } = require('glob');

async function build() {
    const entryPoints = globSync('./src/**/*.ts');
    
    try {
        await esbuild.build({
            entryPoints,
            bundle: false,
            outdir: 'dist',
            format: 'esm',
            platform: 'browser',
            target: ['es2020'],
            sourcemap: true,
            minify: process.env.NODE_ENV === 'production',
            loader: { '.ts': 'ts' }
        });
        console.log('Build completed successfully');
    } catch (error) {
        console.error('Build failed:', error);
        process.exit(1);
    }
}

build();