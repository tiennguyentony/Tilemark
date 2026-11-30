/**
 * Landing (web-ui spec task 3, Requirement 2). The page copy is static in index.html; this
 * script adds the wordmark and the label for ID 1001.
 *
 * The label is the real marked label for ID 1001 at `public/label-1001.png`, which Tony supplies
 * (design.md "Landing content"). Until the file exists the page shows no label image: the
 * figure stays hidden unless the image loads.
 */
import { cropMarksHtml } from './ui/cropMarks'
import { mountWordmark } from './ui/wordmark'

/** Relative to the site root, so the build works under a sub-path. */
export const LANDING_LABEL_FILE = 'label-1001.png'

mountWordmark(document.getElementById('wordmark')!, { home: './' })

const figure = document.getElementById('label')!
const frame = document.getElementById('label-frame')!
const url = import.meta.env.BASE_URL + LANDING_LABEL_FILE

const probe = new Image()
probe.addEventListener('load', () => {
  frame.innerHTML = cropMarksHtml(`<img src="${url}" alt="" width="${probe.naturalWidth}" height="${probe.naturalHeight}" />`, {
    label: 'A marked label: ordinary label artwork with ID 1001 hidden in it',
  })
  figure.hidden = false
})
probe.src = url
