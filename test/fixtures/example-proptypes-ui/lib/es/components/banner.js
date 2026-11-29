import React__default from 'react';
import PropTypes from 'prop-types';

const noop = () => {};

const Banner = React__default.forwardRef(({
  children,
  tone = 'info',
  isDismissible = false,
  onDismiss = noop,
  testId = undefined
}, ref) => /*#__PURE__*/React__default.createElement("div", { ref: ref, "data-tone": tone }, children));
Banner.propTypes = process.env.NODE_ENV !== "production" ? {
  children: PropTypes.node.isRequired,
  tone: PropTypes.oneOf(['info', 'warning']),
  isDismissible: PropTypes.bool,
  onDismiss: PropTypes.func,
  testId: PropTypes.string,
  heading: PropTypes.node
} : {};

export { Banner };
