import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Fragrance } from '../domain/types'
import { fragranceSearch } from '../domain/identity'

interface MapSearchProps {
  nodes: Fragrance[]
  value: string
  onChange: (text: string) => void
  onChoose: (id: string) => void
}

export function MapSearch({ nodes, value, onChange, onChoose }: MapSearchProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const activeOption = useRef<HTMLDivElement>(null)
  const showResults = open && Boolean(value.trim())
  const results = showResults ? nodes.filter(fragranceSearch(value)) : []
  const options = results.slice(0, 50)
  const index = Math.min(active, options.length - 1)

  useEffect(() => {
    activeOption.current?.scrollIntoView?.({ block: 'nearest' })
  }, [index, value])

  function choose(id: string) {
    setOpen(false)
    onChoose(id)
  }

  return (
    <div className="map-search" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }}>
      <div className="search-box">
        <Search size={17} />
        <input
          ref={inputRef}
          aria-label="Find a fragrance" role="combobox" aria-expanded={showResults}
          aria-controls={showResults ? 'search-results' : undefined} aria-autocomplete="list"
          aria-activedescendant={index >= 0 ? `result-${index}` : undefined}
          value={value} placeholder="Find a fragrance…"
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(event) => { setActive(0); setOpen(true); onChange(event.target.value) }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.stopPropagation()
              setOpen(false)
              onChange('')
            } else if (event.key === 'Enter' && options[index]) {
              choose(options[index].id)
            } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault()
              setOpen(true)
              setActive(options.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length : 0)
            }
          }}
        />
        {value && <button type="button" className="icon-button" aria-label="Clear search" onClick={() => { onChange(''); inputRef.current?.focus() }}><X size={16} /></button>}
      </div>
      {showResults && <div className="search-results">
        <div role="listbox" aria-label="Matching fragrances" id="search-results">
          {options.map((node, position) => (
            <div key={node.id} role="option" id={`result-${position}`} aria-selected={position === index}
              ref={position === index ? activeOption : null}
              onMouseDown={(event) => event.preventDefault()} onClick={() => choose(node.id)}>
              <span>{node.name}<small>{node.brand}{node.variant && ` · ${node.variant}`}</small></span>
              <small>{node.owned ? 'Owned' : 'Context'}</small>
            </div>
          ))}
        </div>
        <p role="status">
          {!results.length ? 'No matches. Try another name or adjust the filters.'
            : results.length > options.length ? `Showing the first ${options.length} of ${results.length} matches. Type more to narrow the list.`
            : `${results.length} ${results.length === 1 ? 'match' : 'matches'} in this view`}
        </p>
      </div>}
    </div>
  )
}
