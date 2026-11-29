import * as React from 'react';
import PropTypes from 'prop-types';

const Notice = /*#__PURE__*/React.forwardRef(function Notice(inProps, ref) {
  const { message, variant = 'quiet' } = inProps;
  return /*#__PURE__*/React.createElement("p", { ref: ref, "data-variant": variant }, message);
});
process.env.NODE_ENV !== "production" ? Notice.propTypes /* remove-proptypes */ = {
  message: PropTypes.node,
  variant: PropTypes.oneOf(['quiet', 'loud'])
} : void 0;

export { Notice as default, Notice };
