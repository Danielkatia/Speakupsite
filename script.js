'use strict';

document.addEventListener('DOMContentLoaded', () => {
  const CONFIG = Object.freeze({
    // Create these in EmailJS, then replace the three values below.
    EMAILJS_PUBLIC_KEY: 'Tcxx5UsTqd-QKMw1m',
    EMAILJS_SERVICE_ID: 'service_ahjq53w',
    EMAILJS_TEMPLATE_ID: 'template_kp58cmk',
    CONTACT_RECIPIENT: 'ent.dantech@gmail.com'
  });

  const body = document.body;
  const menuOpenButton = document.querySelector('#menu-open-button');
  const menuCloseButton = document.querySelector('#menu-close-button');
  const navMenu = document.querySelector('.nav-menu');
  const navLinks = document.querySelectorAll('.nav-menu .nav-link');

  const closeMobileMenu = () => {
    body.classList.remove('show-mobile-menu');
    menuOpenButton?.setAttribute('aria-expanded', 'false');
  };

  menuOpenButton?.addEventListener('click', () => {
    const open = body.classList.toggle('show-mobile-menu');
    menuOpenButton.setAttribute('aria-expanded', String(open));
  });

  menuCloseButton?.addEventListener('click', closeMobileMenu);
  navLinks.forEach(link => link.addEventListener('click', closeMobileMenu));

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeMobileMenu();
  });

  // Close mobile navigation when clicking outside the menu.
  document.addEventListener('click', event => {
    if (!body.classList.contains('show-mobile-menu')) return;
    if (navMenu?.contains(event.target) || menuOpenButton?.contains(event.target)) return;
    closeMobileMenu();
  });

  // Lightweight reveal animations.
  const revealItems = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealItems.forEach(item => observer.observe(item));
  } else {
    revealItems.forEach(item => item.classList.add('is-visible'));
  }

  // Testimonials: use Swiper if the existing library is present.
  if (window.Swiper && document.querySelector('.slider-wrapper')) {
    new window.Swiper('.slider-wrapper', {
      loop: true,
      grabCursor: true,
      spaceBetween: 25,
      autoplay: { delay: 5000, disableOnInteraction: false },
      pagination: {
        el: '.swiper-pagination',
        clickable: true,
        dynamicBullets: true
      },
      navigation: {
        nextEl: '.swiper-button-next',
        prevEl: '.swiper-button-prev'
      },
      breakpoints: {
        0: { slidesPerView: 1, spaceBetween: 20 },
        768: { slidesPerView: 2, spaceBetween: 30 },
        1024: { slidesPerView: 3, spaceBetween: 40 }
      }
    });
  }

  // ------------------------------
  // Contact form -> EmailJS -> Gmail
  // ------------------------------
  const contactForm = document.querySelector('#contact-form');
  const formStatus = contactForm?.querySelector('.form-status');
  const submitButton = contactForm?.querySelector('button[type="submit"]');

  const setFormStatus = (message, type = '') => {
    if (!formStatus) return;
    formStatus.textContent = message;
    formStatus.className = `form-status ${type}`.trim();
  };

  const isEmailJsConfigured = () => {
    return window.emailjs &&
      CONFIG.EMAILJS_PUBLIC_KEY !== 'Tcxx5UsTqd-QKMw1m' &&
      CONFIG.EMAILJS_SERVICE_ID !== 'service_ahjq53w' &&
      CONFIG.EMAILJS_TEMPLATE_ID !== 'template_kp58cmk';
  };

  if (window.emailjs) {
    window.emailjs.init({ publicKey: CONFIG.EMAILJS_PUBLIC_KEY });
  }

  contactForm?.addEventListener('submit', async event => {
    event.preventDefault();

    // Honeypot catches basic bots without bothering genuine users.
    const honeypot = contactForm.elements.website?.value.trim();
    if (honeypot) return;

    if (!contactForm.checkValidity()) {
      contactForm.reportValidity();
      return;
    }

    if (!isEmailJsConfigured()) {
      setFormStatus('The email service is not configured yet. Please use WhatsApp or email us directly.', 'error');
      return;
    }

    const originalButtonHTML = submitButton?.innerHTML;
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.innerHTML = 'Sending… <i class="fa-solid fa-spinner fa-spin"></i>';
    }
    setFormStatus('Sending your message…', 'sending');

    try {
      await window.emailjs.sendForm(
        CONFIG.EMAILJS_SERVICE_ID,
        CONFIG.EMAILJS_TEMPLATE_ID,
        contactForm
      );

      contactForm.reset();
      setFormStatus(`Message sent successfully. We will get back to you at ${CONFIG.CONTACT_RECIPIENT}.`, 'success');
    } catch (error) {
      console.error('EmailJS contact form error:', error);
      setFormStatus('We could not send the message right now. Please try again or contact us through WhatsApp.', 'error');
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.innerHTML = originalButtonHTML || 'Send message';
      }
    }
  });

  const year = document.querySelector('#year');
  if (year) year.textContent = String(new Date().getFullYear());
});
