import React, { useRef, useState, useEffect, useCallback } from 'react'
import PropTypes from 'prop-types'

const MIN_THUMB = 24

/**
 * 自绘横向滚动条：不依赖系统原生 overlay，Windows / macOS 均常显。
 * scrollTargets：需要读写 scrollLeft 的节点（表头 / 表体等）。
 */
const HScrollbar = ({ totalWidth, scrollTargets }) => {
  const trackRef = useRef(null)
  const draggingRef = useRef(null)
  const [thumb, setThumb] = useState({
    width: 0,
    left: 0,
    visible: false
  })

  const getTargets = useCallback(() => {
    const list =
      typeof scrollTargets === 'function' ? scrollTargets() : scrollTargets
    return (list || []).filter(Boolean)
  }, [scrollTargets])

  const updateFromScroll = useCallback(() => {
    const track = trackRef.current
    const target = getTargets()[0]
    if (!track || !target) return

    const viewW = target.clientWidth
    const contentW = Math.max(target.scrollWidth, totalWidth || 0)

    if (contentW <= viewW + 1) {
      setThumb({ width: 0, left: 0, visible: false })
      return
    }

    // 不可用 display:none 藏条，否则 trackW=0 永远算不出滑块；宽取轨道或视口
    const trackW = track.clientWidth || viewW
    if (!trackW) return

    const thumbW = Math.max(MIN_THUMB, (viewW / contentW) * trackW)
    const maxScroll = contentW - viewW
    const maxThumb = Math.max(trackW - thumbW, 0)
    const left =
      maxScroll <= 0 ? 0 : (target.scrollLeft / maxScroll) * maxThumb

    setThumb({ width: thumbW, left, visible: true })
  }, [getTargets, totalWidth])

  const setScrollLeft = useCallback(
    next => {
      getTargets().forEach(el => {
        if (el.scrollLeft !== next) {
          el.scrollLeft = next
        }
      })
      updateFromScroll()
    },
    [getTargets, updateFromScroll]
  )

  useEffect(() => {
    let cancelled = false
    let ro = null
    let bound = []

    const unbind = () => {
      bound.forEach(t =>
        t.removeEventListener('scroll', updateFromScroll, false)
      )
      bound = []
      if (ro) {
        ro.disconnect()
        ro = null
      }
    }

    const bind = () => {
      if (cancelled) return
      unbind()
      bound = getTargets()
      if (!bound.length) return
      bound.forEach(t => t.addEventListener('scroll', updateFromScroll, false))
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(updateFromScroll)
        if (trackRef.current) ro.observe(trackRef.current)
        bound.forEach(t => ro.observe(t))
      }
      updateFromScroll()
    }

    // 父级 ref 首帧可能为空，rAF + 短延迟再绑一次
    bind()
    const raf = requestAnimationFrame(bind)
    const timer = setTimeout(bind, 50)
    window.addEventListener('resize', updateFromScroll)

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      unbind()
      window.removeEventListener('resize', updateFromScroll)
    }
  }, [getTargets, updateFromScroll, totalWidth])

  const onThumbPointerDown = e => {
    e.preventDefault()
    e.stopPropagation()
    const target = getTargets()[0]
    const track = trackRef.current
    if (!target || !track) return

    const maxScroll = target.scrollWidth - target.clientWidth
    draggingRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startScroll: target.scrollLeft,
      trackW: track.clientWidth,
      thumbW: thumb.width,
      maxScroll
    }

    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch (err) {
      // ignore
    }
  }

  const onThumbPointerMove = e => {
    const d = draggingRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const maxThumb = d.trackW - d.thumbW
    if (maxThumb <= 0 || d.maxScroll <= 0) return
    const delta = e.clientX - d.startX
    const next = d.startScroll + (delta / maxThumb) * d.maxScroll
    setScrollLeft(Math.max(0, Math.min(d.maxScroll, next)))
  }

  const onThumbPointerUp = e => {
    const d = draggingRef.current
    if (!d || d.pointerId !== e.pointerId) return
    draggingRef.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch (err) {
      // ignore
    }
  }

  const onTrackPointerDown = e => {
    if (e.target !== trackRef.current) return
    const target = getTargets()[0]
    const track = trackRef.current
    if (!target || !track) return

    const rect = track.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const trackW = track.clientWidth
    const thumbW = thumb.width
    const maxScroll = target.scrollWidth - target.clientWidth
    const maxThumb = trackW - thumbW
    if (maxScroll <= 0 || maxThumb <= 0) return

    const next = ((clickX - thumbW / 2) / maxThumb) * maxScroll
    setScrollLeft(Math.max(0, Math.min(maxScroll, next)))
  }

  return (
    <div
      className='gm-table-x-h-scrollbar'
      aria-hidden={!thumb.visible}
      style={
        thumb.visible
          ? undefined
          : { height: 0, padding: 0, border: 'none', overflow: 'hidden' }
      }
    >
      <div
        ref={trackRef}
        className='gm-table-x-h-scrollbar-track'
        onPointerDown={onTrackPointerDown}
      >
        <div
          className='gm-table-x-h-scrollbar-thumb'
          style={{
            width: thumb.width,
            transform: `translateX(${thumb.left}px)`
          }}
          onPointerDown={onThumbPointerDown}
          onPointerMove={onThumbPointerMove}
          onPointerUp={onThumbPointerUp}
          onPointerCancel={onThumbPointerUp}
        />
      </div>
    </div>
  )
}

HScrollbar.propTypes = {
  totalWidth: PropTypes.number,
  scrollTargets: PropTypes.oneOfType([PropTypes.array, PropTypes.func])
}

export default HScrollbar
