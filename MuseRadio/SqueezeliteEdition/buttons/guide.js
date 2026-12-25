(() => {
  const byId = id => document.getElementById(id);
  const links = Array.from(document.querySelectorAll('#steps a'));
  const motion = byId('motion');
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  const gesture = byId('gesture');
  let animated = !media.matches;
  let index = 0;
  function showMedia(image) {
    image.src = animated ? image.dataset.motion : image.dataset.motion.replace('.gif', '.png');
  }
  function showStep(next) {
    index = next;
    links.forEach((link,i) => {
      if (i===next) link.setAttribute('aria-current','step');
      else link.removeAttribute('aria-current');
    });
    const link=links[next];
    const label=link.querySelector('span').textContent;
    gesture.dataset.motion=link.getAttribute('href');
    gesture.alt=label + '. ' + link.lastChild.textContent;
    showMedia(gesture);
    byId('count').textContent=next===4?'Later':(next+1)+' / 4';
    byId('prev').disabled=!next;
    byId('next').textContent=next>=3?'Restart guide':'Next →';
  }
  function updateMotion() {
    motion.textContent=animated?'Still images':'Play GIFs';
    document.querySelectorAll('[data-motion]').forEach(showMedia);
  }
  links.forEach((link,i) => {
    link.addEventListener('click',event => {
      if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showStep(i);
      if (matchMedia('(max-width: 780px)').matches) byId('detail').scrollIntoView({block:'start'});
    });
  });
  byId('prev').onclick=() => showStep(Math.max(0,index-1));
  byId('next').onclick=() => showStep(index>=3?0:index+1);
  motion.onclick=() => { animated=!animated; updateMotion(); };
  media.addEventListener('change',() => { animated=!media.matches; updateMotion(); });
  showStep(0);
  updateMotion();
  byId('pager').hidden=motion.hidden=false;
})();
