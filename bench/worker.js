// Times one program, then the page throws this worker away. So each one starts fresh,
// and the page stays awake.
importScripts('shader.js', 'jbbj.js', 'wasm.js', 'compile.js', 'time.js', 'programs.js');
onmessage = ({ data: { lang, name } }) => {
  try {
    let compiler = jbbjCompiler;
    try { compiler.build('return 1')(); } catch { compiler = null; }
    postMessage(jbbjBench.measure(lang, name, benchKit[lang === 'js' ? 'js' : 'jbbj'][name], { jbbj, compiler, modules: benchKit.modules }));
  } catch (e) { postMessage({ error: String((e && e.message) || e) }); }
};
